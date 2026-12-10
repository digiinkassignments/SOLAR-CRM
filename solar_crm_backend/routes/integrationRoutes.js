const router = require('express').Router();
const crypto = require('crypto');
const { verifyToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { encrypt, decrypt, equal, signature, leadFields } = require('../utils/integrationSecurity');
const providers = ['meta_ads', 'google_ads', 'whatsapp'];
const ready = new WeakSet();
async function ensure(db) {
  await require('../services/leadActivityEvents').prepare(db);
  if (ready.has(db)) return;
  await db.query(
    `CREATE TABLE IF NOT EXISTS crm_integrations (provider VARCHAR(32) PRIMARY KEY, config_json TEXT NOT NULL, secrets_encrypted TEXT NOT NULL, enabled TINYINT DEFAULT 0, verified_at DATETIME NULL, last_event_at DATETIME NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`
  );
  await db.query(
    `CREATE TABLE IF NOT EXISTS crm_integration_events (id BIGINT AUTO_INCREMENT PRIMARY KEY, provider VARCHAR(32) NOT NULL, external_id VARCHAR(191) NOT NULL, event_type VARCHAR(50) NOT NULL, status VARCHAR(40) NOT NULL, lead_id INT NULL, detail VARCHAR(500) NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, UNIQUE KEY provider_external (provider, external_id))`
  );
  ready.add(db);
}
router.use(async (req, res, next) => {
  if (!req.clientInfo?.id)
    return res
      .status(404)
      .json({ success: false, message: 'Use your company CRM domain for integrations.' });
  try {
    await ensure(req.db);
    next();
  } catch {
    res.status(503).json({ success: false, message: 'Integration storage unavailable.' });
  }
});
const limited = new Map();
router.use((req, res, next) => {
  const key = `${req.clientInfo.id}:${req.ip}:${req.path.startsWith('/webhooks/') ? 'hook' : 'admin'}`;
  const now = Date.now();
  let entry = limited.get(key);
  if (!entry || now - entry.start > 60000) {
    entry = { start: now, count: 0 };
    limited.set(key, entry);
  }
  if (++entry.count > 300)
    return res.status(429).json({ success: false, message: 'Try again shortly.' });
  if (limited.size > 10000)
    for (const [k, v] of limited) if (now - v.start > 60000) limited.delete(k);
  next();
});
async function load(req, provider) {
  if (!providers.includes(provider)) throw new Error('Invalid provider');
  const [rows] = await req.db.query('SELECT * FROM crm_integrations WHERE provider = ?', [
    provider,
  ]);
  if (!rows.length) return null;
  const row = rows[0];
  return {
    ...row,
    config: JSON.parse(row.config_json),
    secrets: decrypt(row.secrets_encrypted, `${req.clientInfo.id}:${provider}`),
  };
}
function publicRow(row) {
  if (!row) return null;
  return {
    provider: row.provider,
    config: row.config,
    enabled: Boolean(row.enabled),
    verified_at: row.verified_at,
    last_event_at: row.last_event_at,
    configured_secrets: Object.keys(row.secrets).filter((k) => row.secrets[k]),
    webhook_key: row.secrets.webhook_key || '',
  };
}
async function graph(row, resource, params = {}) {
  const url = new URL(`https://graph.facebook.com/${row.config.api_version}/${resource}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (row.secrets.app_secret)
    url.searchParams.set(
      'appsecret_proof',
      crypto
        .createHmac('sha256', row.secrets.app_secret)
        .update(row.secrets.access_token)
        .digest('hex')
    );
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${row.secrets.access_token}` },
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json();
  if (!response.ok || data.error)
    throw Object.assign(new Error('Provider rejected the connection. Check IDs, token permissions and app access.'), {
      code: 'GRAPH_REQUEST_FAILED', providerCode: data.error?.code, providerSubcode: data.error?.error_subcode,
    });
  return data;
}
const receiveLead = require('../services/automaticLeadIntake').receive;
router.get('/webhooks/:provider', async (req, res) => {
  try {
    const row = await load(req, req.params.provider);
    const mode = req.query['hub.mode'] || req.query['hub_mode'];
    const token = String(req.query['hub.verify_token'] || req.query['hub_verify_token'] || '').trim();
    const challenge = req.query['hub.challenge'] || req.query['hub_challenge'];
    if (
      !row?.enabled ||
      req.params.provider === 'google_ads' ||
      mode !== 'subscribe' ||
      !equal(token, String(row.secrets.webhook_key || '').trim())
    )
      return res.sendStatus(403);
    res.status(200).type('text/plain').send(String(challenge || ''));
  } catch {
    res.sendStatus(403);
  }
});
router.post('/webhooks/:provider', async (req, res) => {
  try {
    const provider = req.params.provider,
      row = await load(req, provider);
    if (!row?.enabled) return res.sendStatus(403);
    if (provider === 'google_ads') {
      if (!equal(req.body.google_key, row.secrets.webhook_key)) return res.sendStatus(403);
      if (req.body.is_test) {
        await req.db.query(
          'UPDATE crm_integrations SET last_event_at=NOW(),verified_at=NOW() WHERE provider=?',
          [provider]
        );
        return res.json({ success: true, test: true });
      }
      if (!req.body.lead_id)
        return res.status(400).json({ success: false, message: 'Missing lead ID' });
      await receiveLead(
        req,
        provider,
        req.body.lead_id,
        leadFields(req.body.user_column_data, true),
        `Google Ads campaign: ${String(req.body.campaign_id || '').slice(0, 100)}; form: ${String(req.body.form_id || '').slice(0, 100)}`
      );
    } else {
      if (
        !signature(req.integrationRawBody, row.secrets.app_secret, req.get('x-hub-signature-256'))
      )
        return res.sendStatus(403);
      if (provider === 'meta_ads') {
        if (req.body.object !== 'page') return res.sendStatus(400);
        for (const entry of req.body.entry || []) {
          if (!require('../services/metaLeadAds').settings(row).pages.some(page=>page.id===String(entry.id))) continue;
          for (const change of entry.changes || []) {
            if (change.field !== 'leadgen') continue;
            const id = String(change.value?.leadgen_id || '');
            if (!/^\d+$/.test(id)) continue;
            if(row.config.lead_ads?.version===1){await require('../services/metaLeadQueue').enqueue(req,row,String(entry.id),change.value);continue;}
            const lead = await graph(row, id, { fields: 'field_data' });
            await require('../services/metaLeadIntake').receive(
              req,
              id,
              lead,
              `Meta Ads form: ${String(change.value.form_id || '').slice(0, 100)}`
            );
          }
        }
      } else {
        if (req.body.object !== 'whatsapp_business_account') return res.sendStatus(400);
        for (const entry of req.body.entry || []) {
          if (String(entry.id) !== row.config.waba_id) continue;
          for (const change of entry.changes || []) {
            const value = change.value || {};
            if (String(value.metadata?.phone_number_id) !== row.config.phone_number_id) continue;
            for (const message of value.messages || []) {
              let mobile;
              try {
                mobile = require('../services/duplicateRecords').normalize(message.from);
              } catch {
                mobile = null;
              }
              if (mobile)
                await receiveLead(
                  req,
                  provider,
                  message.id,
                  {
                    customer_name:
                      value.contacts?.find((c) => String(c.wa_id) === String(message.from))?.profile
                        ?.name || 'WhatsApp enquiry',
                    mobile_number: mobile,
                  },
                  `WhatsApp ${String(message.type || 'message').slice(0, 50)} enquiry`
                );
              else
                await req.db.query(
                  "INSERT IGNORE INTO crm_integration_events(provider,external_id,event_type,status,detail) VALUES (?,?,'inbound_message','received','Non-Indian number; manual follow-up required')",
                  [provider, String(message.id).slice(0, 191)]
                );
            }
            for (const status of value.statuses || []) {
              await require('../services/leadActivityEvents').delivery(req.db,status);
              await req.db.query(
                "INSERT IGNORE INTO crm_integration_events (provider,external_id,event_type,status,detail) VALUES (?,?, 'delivery',?,?)",
                [
                  provider,
                  `${status.id}:${status.status}`.slice(0, 191),
                  String(status.status).slice(0, 40),
                  `Message ID: ${String(status.id).slice(0, 150)}`,
                ]
              );
            }
          }
        }
      }
    }
    await req.db.query('UPDATE crm_integrations SET last_event_at=NOW() WHERE provider=?', [
      provider,
    ]);
    res.json({ success: true });
    if(provider==='meta_ads' && row.config.lead_ads?.version===1)require('../services/metaLeadQueue').kick(req.db,req.clientInfo.id);
  } catch (error) {
    console.error('Integration webhook failed:', error.code || 'PROCESSING_FAILED',
      JSON.stringify({ providerCode: error.providerCode, providerSubcode: error.providerSubcode }));
    res
      .status(502)
      .json({ success: false, message: 'Webhook processing failed; delivery may be retried.' });
  }
});
router.use(verifyToken, authorizeRoles(1, 2));
router.use((req, res, next) => {
  if (
    req.user?.client_id &&
    req.clientInfo?.id &&
    Number(req.user.client_id) !== Number(req.clientInfo.id)
  )
    return res
      .status(403)
      .json({
        success: false,
        message: 'Sign out and sign in to this company again to manage integrations.',
      });
  next();
});
router.get('/', async (req, res) => {
  try {
    const configs = await Promise.all(providers.map((p) => load(req, p)));
    const [events] = await req.db.query(
      'SELECT id,provider,event_type,status,lead_id,detail,created_at FROM crm_integration_events ORDER BY id DESC LIMIT 30'
    );
    res.json({
      success: true,
      data: { integrations: configs.filter(Boolean).map(publicRow), events },
    });
  } catch {
    res.status(503).json({ success: false, message: 'Could not read integrations.' });
  }
});
router.use('/meta_ads',require('./metaLeadAdsRoutes'));
router.use('/aisensy', require('./aisensyRoutes'));
router.put('/:provider', async (req, res) => {
  try {
    const provider = req.params.provider;
    if (!providers.includes(provider)) return res.sendStatus(404);
    const previous = await load(req, provider);
    const input = req.body.config || {};
    const config = {
      ...(provider==='meta_ads'?previous?.config||{}:{}),
      api_version: String(input.api_version || 'v26.0'),
      page_id: String(input.page_id || ''),
      phone_number_id: String(input.phone_number_id || ''),
      waba_id: String(input.waba_id || ''),
    };
    if (
      !/^v\d{2}\.0$/.test(config.api_version) ||
      [config.page_id, config.phone_number_id, config.waba_id].some(
        (v) => v && !/^\d{1,30}$/.test(v)
      )
    )
      return res
        .status(400)
        .json({
          success: false,
          message: 'Enter valid numeric provider IDs and a version such as v26.0.',
        });
    const secrets = { ...(previous?.secrets || {}) };
    if(provider==='meta_ads' && previous?.config.lead_ads?.version===1) return res.status(409).json({message:'Use the Meta Lead Ads workspace to update this connection.'});
    for (const field of ['access_token', 'app_secret', 'webhook_key'])
      if (typeof req.body.secrets?.[field] === 'string' && req.body.secrets[field].trim()) {
        if (req.body.secrets[field].length > 4096) return res.sendStatus(400);
        secrets[field] = req.body.secrets[field].trim();
      }
    if (secrets.webhook_key && secrets.webhook_key.length < 16)
      return res
        .status(400)
        .json({ success: false, message: 'Use a webhook key of at least 16 characters.' });
    const enabled = req.body.enabled === true;
    if (
      enabled &&
      (!secrets.webhook_key ||
        (provider !== 'google_ads' && (!secrets.access_token || !secrets.app_secret)) ||
        (provider === 'meta_ads' && !config.page_id) ||
        (provider === 'whatsapp' && (!config.waba_id || !config.phone_number_id)))
    )
      return res
        .status(400)
        .json({
          success: false,
          message: 'Complete the required IDs, token, app secret and webhook key before enabling.',
        });
    await req.db.query(
      'INSERT INTO crm_integrations (provider,config_json,secrets_encrypted,enabled) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE config_json=VALUES(config_json),secrets_encrypted=VALUES(secrets_encrypted),enabled=VALUES(enabled),verified_at=NULL',
      [
        provider,
        JSON.stringify(config),
        encrypt(secrets, `${req.clientInfo.id}:${provider}`),
        enabled ? 1 : 0,
      ]
    );
    res.json({
      success: true,
      data: publicRow(await load(req, provider)),
      message: 'Settings saved. Verify credentials and finish provider webhook setup.',
    });
  } catch {
    res
      .status(503)
      .json({
        success: false,
        message: 'Could not save. Check integration encryption configuration.',
      });
  }
});
router.post('/:provider/verify', async (req, res) => {
  try {
    const row = await load(req, req.params.provider);
    if (!row?.enabled)
      return res
        .status(400)
        .json({ success: false, message: 'Save and enable this connection first.' });
    if (row.provider === 'google_ads')
      return res.json({
        success: true,
        message: 'Send test data from your Google Ads lead form to verify webhook delivery.',
      });
    const data = await graph(
      row,
      row.provider === 'meta_ads' ? row.config.page_id : row.config.phone_number_id,
      { fields: row.provider === 'meta_ads' ? 'id,name' : 'id,display_phone_number' }
    );
    if (
      String(data.id) !==
      (row.provider === 'meta_ads' ? row.config.page_id : row.config.phone_number_id)
    )
      throw Error();
    await req.db.query('UPDATE crm_integrations SET verified_at=NOW() WHERE provider=?', [
      row.provider,
    ]);
    res.json({
      success: true,
      message:
        'Provider credentials verified. Webhook subscription must also be configured in Meta.',
    });
  } catch {
    res
      .status(400)
      .json({
        success: false,
        message: 'Verification failed. Check IDs, access token and permissions.',
      });
  }
});
router.post('/whatsapp/send-template', async (req, res) => {
  try {
    const row = await load(req, 'whatsapp');
    if (!row?.enabled || !row.verified_at)
      return res.status(400).json({ success: false, message: 'Enable and verify WhatsApp first.' });
    const { to, template, language, parameters = [], consent } = req.body;
    let activityLead = null;
    if (req.body.lead_id) {
      if (!await require('../models/leadModel').isLeadAccessibleByUser(req.body.lead_id,req.user.role_id,req.user.id,req.db)) return res.sendStatus(404);
      const [[lead]]=await req.db.query('SELECT id,mobile_number FROM leads WHERE id=? AND is_deleted=0',[req.body.lead_id]);
      const normalize=value=>{const digits=String(value||'').replace(/\D/g,'');return digits.length===10?'91'+digits:digits;};
      if (!lead || normalize(lead.mobile_number)!==normalize(to)) return res.status(400).json({message:'The WhatsApp recipient must match this lead.'});
      activityLead=lead.id;
    }

    if (
      consent !== true ||
      !/^\d{8,15}$/.test(String(to)) ||
      !/^[a-z0-9_]{1,512}$/.test(template || '') ||
      !/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(language || '') ||
      !Array.isArray(parameters) ||
      parameters.length > 20 ||
      parameters.some((p) => typeof p !== 'string' || p.length > 1024)
    )
      return res
        .status(400)
        .json({
          success: false,
          message:
            'Use an opted-in recipient, country-code phone number, approved template, language and valid text parameters.',
        });
    const payload = {
      messaging_product: 'whatsapp',
      to: String(to),
      type: 'template',
      template: {
        name: template,
        language: { code: language },
        ...(parameters.length
          ? {
              components: [
                { type: 'body', parameters: parameters.map((text) => ({ type: 'text', text })) },
              ],
            }
          : {}),
      },
    };
    const response = await fetch(
      `https://graph.facebook.com/${row.config.api_version}/${row.config.phone_number_id}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${row.secrets.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      }
    );
    const result = await response.json();
    if (!response.ok || !result.messages?.[0]?.id)
      return res
        .status(502)
        .json({
          success: false,
          message:
            'WhatsApp rejected the template. Check approval, language, parameters and recipient eligibility.',
        });
    await req.db.query(
      "INSERT INTO crm_integration_events (provider,external_id,event_type,status,detail,lead_id) VALUES ('whatsapp',?,'template','accepted',?,?)",
      [
        result.messages[0].id,
        `Template: ${template}; recipient: ${to}; opt-in confirmed by user ${req.user.id}`,
        activityLead,
      ]
    );
    if (activityLead) await require('../services/leadActivityEvents').safe(req.db,{key:'whatsapp:accepted:'+result.messages[0].id,leadId:activityLead,type:'WhatsApp Accepted',actorId:req.user.id,text:`WhatsApp provider accepted template ${template}; delivery is awaiting confirmation.`,metadata:{message_id:result.messages[0].id,template,delivery_status:'accepted'}});
    res.json({
      success: true,
      message: 'WhatsApp accepted the message. Delivery is confirmed separately by webhook.',
    });
  } catch {
    res
      .status(502)
      .json({
        success: false,
        message: 'Message result is uncertain. Check delivery activity before retrying.',
      });
  }
});
module.exports = router;
