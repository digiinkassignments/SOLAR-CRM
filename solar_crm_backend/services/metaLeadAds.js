const crypto = require('crypto');
const security = require('../utils/integrationSecurity');
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), {
    status
  });
};
const numeric = value => /^\d{1,30}$/.test(String(value || ''));
const targets = Object.freeze({
  customer_name: 'Customer name',
  mobile_number: 'Mobile number',
  email: 'Email',
  address: 'Address',
  city: 'City',
  state: 'State',
  pincode: 'PIN code',
  required_kw: 'Required capacity (kW)',
  solar_requirement: 'Customer type'
});
const aliases = {
  customer_name: ['full_name', 'name', 'customer_name', 'your_name'],
  mobile_number: ['phone_number', 'phone', 'whatsapp_number', 'mobile_number', 'mobile', 'contact_number'],
  email: ['email', 'email_address', 'work_email'],
  address: ['street_address', 'address', 'full_address'],
  city: ['city', 'town'],
  state: ['state', 'province'],
  pincode: ['postal_code', 'zip_code', 'post_code', 'zip', 'pincode'],
  required_kw: ['required_kw', 'capacity_kw', 'system_capacity_kw'],
  solar_requirement: ['solar_requirement', 'customer_type']
};
const key = value => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
function mapping(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Choose valid field mappings.');
  const result = {};
  for (const [target, source] of Object.entries(value)) {
    if (!Object.hasOwn(targets, target) || typeof source !== 'string' || source.length > 200 || /[\x00-\x1f]/.test(source)) fail('Invalid field mapping.');
    if (source === '__ignore__' && ['customer_name', 'mobile_number'].includes(target)) fail('Name and mobile number cannot be ignored.');
    if (source.trim()) result[target] = source.trim();
  }
  return result;
}
function settings(row) {
  const current = row?.config?.lead_ads;
  return current?.version === 1 ? current : {
    version: 1,
    pages: row?.config?.page_id ? [{
      id: row.config.page_id,
      name: row.config.page_id
    }] : [],
    form_mode: 'all',
    selected_form_ids: [],
    mapping: {},
    forms: {},
    include_answers: true
  };
}
function version(row) {
  return row ? crypto.createHash('sha256').update(JSON.stringify([row.config, row.secrets_encrypted, Number(row.enabled)])).digest('hex') : 'new';
}
async function load(db, tenantId, lock = false) {
  const [[row]] = await db.query("SELECT * FROM crm_integrations WHERE provider='meta_ads'" + (lock ? " FOR UPDATE" : ""));
  return row ? {
    ...row,
    config: JSON.parse(row.config_json),
    secrets: security.decrypt(row.secrets_encrypted, `${tenantId}:meta_ads`)
  } : null;
}
function publicConnection(row) {
  return {
    settings: settings(row),
    version: version(row),
    enabled: !!row?.enabled,
    verified_at: row?.verified_at || null,
    last_event_at: row?.last_event_at || null,
    has_access_token: !!row?.secrets.access_token,
    has_app_secret: !!row?.secrets.app_secret,
    webhook_key: row?.secrets.webhook_key || '',
    api_version: row?.config.api_version || 'v26.0',
    page_id: row?.config.page_id || '',
    app_id: row?.config.app_id || '',
    advanced_mode: row?.config?.lead_ads?.version !== 1
  };
}
async function graph(row, resource, params = {}, method = 'GET', token) {
  if (!/^(?:me(?:\/accounts)?|\d{1,30}(?:\/(?:leadgen_forms|subscribed_apps))?)$/.test(resource)) fail('Invalid Meta resource.');
  const access = token || row?.secrets.access_token;
  if (!access) fail('Add an authorised Meta access token in Connection settings.');
  const url = new URL(`https://graph.facebook.com/${row.config.api_version}/${resource}`);
  const input = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null));
  if (row.secrets.app_secret) input.set('appsecret_proof', crypto.createHmac('sha256', row.secrets.app_secret).update(access).digest('hex'));
  if (method === 'GET') url.search = input.toString();
  let response, data;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${access}`,
        ...(method === 'POST' ? {
          'Content-Type': 'application/x-www-form-urlencoded'
        } : {})
      },
      ...(method === 'POST' ? {
        body: input.toString()
      } : {}),
      signal: AbortSignal.timeout(12000)
    });
    data = await response.json();
  } catch {
    fail('Meta is temporarily unavailable. Retry shortly.', 502);
  }
  if (!response.ok || data.error) {
    const code = Number(data.error?.code);
    const message = code === 190 ? 'Meta access expired or was revoked. Update your token in Connection settings.' : code === 10 || code === 200 ? 'Meta denied access. Check Page lead access and the leads_retrieval / pages_manage_metadata permissions.' : code === 4 || code === 17 || code === 32 || code === 613 || response.status === 429 ? 'Meta rate limit reached. Automatic retries will continue shortly.' : 'Meta could not complete this request. Check Page access, token and form permissions.';
    throw Object.assign(Error(message), {
      status: 400,
      providerCode: code,
      retryable: response.status >= 500 || [4, 17, 32, 613].includes(code) || response.status === 429
    });
  }
  return data;
}
const pageToken = (row, id) => row.secrets.page_tokens?.[id] || row.secrets.access_token;
async function pages(row, tenantId, after) {
  if (!row) fail('Save your Meta connection first.');
  if (after && !/^[a-zA-Z0-9_=-]{1,2000}$/.test(after)) fail('Invalid page cursor.');
  let data;
  try {
    data = await graph(row, 'me/accounts', {
      fields: 'id,name,access_token',
      limit: '50',
      after
    });
  } catch (error) {
    if (!row.config.page_id || after) throw error;
    const current = await graph(row, row.config.page_id, {
      fields: 'id,name'
    });
    data = {
      data: [{
        ...current,
        access_token: row.secrets.access_token
      }]
    };
  }
  const available = (data.data || []).filter(p => numeric(p.id)).slice(0, 50);
  const ticket = security.encrypt({
    tokens: Object.fromEntries(available.filter(p => p.access_token).map(p => [String(p.id), p.access_token])),
    expires: Date.now() + 30 * 60000
  }, `${tenantId}:meta-pages`);
  return {
    pages: available.map(p => ({
      id: String(p.id),
      name: String(p.name || p.id).slice(0, 200)
    })),
    ticket,
    next_cursor: data.paging?.next ? data.paging?.cursors?.after || null : null
  };
}
async function forms(row, pageId, after) {
  if (!settings(row).pages.some(p => p.id === pageId)) fail('Save this Page in your connection first.');
  if (after && !/^[a-zA-Z0-9_=-]{1,2000}$/.test(after)) fail('Invalid form cursor.');
  const data = await graph(row, `${pageId}/leadgen_forms`, {
    fields: 'id,name,status,questions',
    limit: '50',
    after
  }, 'GET', pageToken(row, pageId));
  return {
    forms: (data.data || []).filter(f => numeric(f.id)).slice(0, 50).map(f => ({
      id: String(f.id),
      page_id: pageId,
      name: String(f.name || f.id).slice(0, 200),
      status: String(f.status || ''),
      fields: (f.questions || []).slice(0, 100).map(q => ({
        key: String(q.key || q.name || q.type || '').slice(0, 200),
        label: String(q.label || q.key || q.type || '').slice(0, 250)
      })).filter(q => q.key)
    })),
    next_cursor: data.paging?.next ? data.paging?.cursors?.after || null : null
  };
}
function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Complete the Meta sync settings.');
  if (!Array.isArray(input.pages) || input.pages.length > 25) fail('Select up to 25 Facebook Pages.');
  const pages = input.pages.map(p => {
    if (!numeric(p?.id)) fail('Select a valid Facebook Page.');
    return {
      id: String(p.id),
      name: String(p.name || p.id).slice(0, 200)
    };
  });
  if (new Set(pages.map(p => p.id)).size !== pages.length) fail('A Page can only be selected once.');
  if (!['all', 'selected'].includes(input.form_mode)) fail('Choose all forms or selected forms.');
  const selected = input.selected_form_ids || [];
  if (!Array.isArray(selected) || selected.length > 500 || selected.some(id => !numeric(id))) fail('Select valid lead forms.');
  if (input.forms && (typeof input.forms !== 'object' || Array.isArray(input.forms))) fail('Choose valid form settings.');
  const forms = {};
  if (input.forms && Object.keys(input.forms).length > 500) fail('Too many saved forms.');
  for (const [id, form] of Object.entries(input.forms || {})) {
    if (!form || typeof form !== 'object' || !numeric(id) || !pages.some(p => p.id === form.page_id)) fail('Form must belong to a selected Page.');
    forms[id] = {
      page_id: form.page_id,
      name: String(form.name || id).slice(0, 200),
      mapping: mapping(form.mapping),
      fields: Array.isArray(form.fields) ? form.fields.slice(0, 100).map(f => ({
        key: String(f.key || '').slice(0, 200),
        label: String(f.label || f.key || '').slice(0, 250)
      })).filter(f => f.key) : []
    };
  }
  return {
    version: 1,
    pages,
    form_mode: input.form_mode,
    selected_form_ids: [...new Set(selected.map(String))],
    mapping: mapping(input.mapping),
    forms,
    include_answers: input.include_answers !== false
  };
}
async function save(db, tenantId, body) {
  const previous = await load(db, tenantId);
  if (body.version !== version(previous)) fail('These settings changed. Reload before saving.', 409);
  const clean = validate(body.settings),
    connection = body.connection || {},
    secrets = {
      ...(previous?.secrets || {})
    };
  for (const field of ['access_token', 'app_secret', 'webhook_key']) if (connection[field] != null) {
    if (typeof connection[field] !== 'string' || connection[field].length > 4096) fail('Invalid connection credential.');
    if (connection[field].trim()) secrets[field] = connection[field].trim();
  }
  if (connection.access_token?.trim()) secrets.page_tokens = {};
  if (body.page_tickets) {
    if (!Array.isArray(body.page_tickets) || body.page_tickets.length > 20) fail('Discover Pages again before saving.');
    for (const ticket of body.page_tickets) {
      let decoded;
      try {
        decoded = security.decrypt(ticket, `${tenantId}:meta-pages`);
      } catch {
        fail('Page selection expired. Discover Pages again.');
      }
      if (decoded.expires < Date.now()) fail('Page selection expired. Discover Pages again.');
      secrets.page_tokens = {
        ...(secrets.page_tokens || {}),
        ...decoded.tokens
      };
    }
  }
  // Keep tokens for connected Pages only; provider credentials never leave the server.
  secrets.page_tokens = Object.fromEntries(Object.entries(secrets.page_tokens || {}).filter(([id]) => clean.pages.some(p => p.id === id)));
  if (!secrets.webhook_key) secrets.webhook_key = crypto.randomBytes(24).toString('hex');
  if (secrets.webhook_key.length < 16) fail('Use a webhook verify token of at least 16 characters.');
  const enabled = body.enabled === true;
  if (enabled && (!clean.pages.length || !secrets.access_token || !secrets.app_secret)) fail('Choose a Page and complete the access token and app secret before enabling auto-sync.');
  if (enabled && clean.form_mode === 'selected' && !clean.selected_form_ids.length) fail('Select at least one form or choose All forms.');
  const api_version = connection.api_version || previous?.config.api_version || 'v26.0';
  if (!/^v\d{2}\.0$/.test(api_version)) fail('Enter a valid Graph API version.');
  const app_id = String(connection.app_id ?? previous?.config.app_id ?? '');
  if (app_id && !numeric(app_id)) fail('Enter a numeric Meta App ID.');
  const config = {
    ...(previous?.config || {}),
    api_version,
    app_id,
    page_id: clean.pages[0]?.id || '',
    lead_ads: clean
  };
  const encrypted = security.encrypt(secrets, `${tenantId}:meta_ads`);
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const latest = await load(c, tenantId, true);
    if (version(latest) !== body.version) fail('These settings changed. Reload before saving.', 409);
    await c.query("INSERT INTO crm_integrations(provider,config_json,secrets_encrypted,enabled) VALUES ('meta_ads',?,?,?) ON DUPLICATE KEY UPDATE config_json=VALUES(config_json),secrets_encrypted=VALUES(secrets_encrypted),enabled=VALUES(enabled),verified_at=NULL", [JSON.stringify(config), encrypted, enabled ? 1 : 0]);
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
  return publicConnection(await load(db, tenantId));
}
function allows(row, pageId, formId) {
  const s = settings(row);
  return !!row?.enabled && s.pages.some(p => p.id === String(pageId)) && (s.form_mode === 'all' || s.selected_form_ids.includes(String(formId)));
}
function mapLead(lead, config, formId) {
  const values = Object.fromEntries((lead.field_data || []).map(f => [key(f.name), String(f.values?.[0] || '').trim().slice(0, 2000)]));
  const map = {
      ...config.mapping,
      ...config.forms?.[formId]?.mapping
    },
    result = {};
  for (const target of Object.keys(targets)) {
    const source = map[target];
    result[target] = source === '__ignore__' ? null : source ? values[key(source)] || null : (aliases[target] || []).map(name => values[name]).find(Boolean) || null;
  }
  if (!map.customer_name && !result.customer_name) result.customer_name = [values.first_name, values.last_name].filter(Boolean).join(' ');
  if (!String(result.customer_name || '').trim() || !result.mobile_number) fail('Name and mobile mapping are required.');
  result.customer_name = String(result.customer_name).slice(0, 150);
  result.mobile_number = String(result.mobile_number).replace(/[^+0-9]/g, '');
  for (const [field, max] of Object.entries({
    email: 150,
    address: 2000,
    city: 100,
    state: 100,
    pincode: 20
  })) if (result[field]) result[field] = String(result[field]).slice(0, max);
  if (result.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email)) result.email = null;
  const capacity = Number(String(result.required_kw || '').replace(/\s*kw\s*$/i, ''));
  result.required_kw = Number.isFinite(capacity) && capacity > 0 && capacity <= 100000 ? capacity : null;
  const type = String(result.solar_requirement || '').toLowerCase();
  result.solar_requirement = type === 'commercial' ? 'Commercial' : type === 'industrial' ? 'Industrial' : 'Residential';
  result.status = 'New Lead';
  return result;
}
async function subscribe(row, pageId) {
  if (!settings(row).pages.some(p => p.id === pageId)) fail('Choose a connected Page.');
  // Preserve existing subscriptions rather than replacing unrelated Page event fields.
  const current = await graph(row, `${pageId}/subscribed_apps`, {
    fields: 'id,subscribed_fields'
  }, 'GET', pageToken(row, pageId));
  if (!row.config.app_id && (current.data || []).length) fail('Add your Meta App ID in Connection settings so existing Page subscriptions can be preserved.');
  const existing = (current.data || []).find(app => String(app.id) === row.config.app_id)?.subscribed_fields || [];
  const data = await graph(row, `${pageId}/subscribed_apps`, {
    subscribed_fields: [...new Set([...existing, 'leadgen'])].join(',')
  }, 'POST', pageToken(row, pageId));
  if (!data.success) fail('Meta did not confirm the Page subscription.');
  return {
    page_id: pageId,
    subscribed: true
  };
}
module.exports = {
  targets,
  mapping,
  settings,
  version,
  load,
  publicConnection,
  graph,
  pageToken,
  pages,
  forms,
  validate,
  save,
  allows,
  mapLead,
  subscribe,
  numeric
};
