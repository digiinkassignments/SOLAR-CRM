const router = require('express').Router();
const ads = require('../services/metaLeadAds'),
  queue = require('../services/metaLeadQueue');
const wrap = fn => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (!e.status) console.error('Meta settings request failed:', e.code || 'INTERNAL');
    res.status(e.status || 503).json({
      success: false,
      message: e.status ? e.message : 'Meta settings are temporarily unavailable. Please retry.'
    });
  }
};
router.get('/workspace', wrap(async (req, res) => res.json({
  success: true,
  data: await queue.workspace(req.db, req.clientInfo.id, req.query)
})));
router.put('/workspace', wrap(async (req, res) => {
  const data = await ads.save(req.db, req.clientInfo.id, req.body);
  res.json({
    success: true,
    data,
    message: 'Meta auto-sync settings saved.'
  });
  if (data.enabled) queue.kick(req.db, req.clientInfo.id);
}));
router.post('/pages', wrap(async (req, res) => res.json({
  success: true,
  data: await ads.pages(await ads.load(req.db, req.clientInfo.id), req.clientInfo.id, req.body.after)
})));
router.post('/forms', wrap(async (req, res) => res.json({
  success: true,
  data: await ads.forms(await ads.load(req.db, req.clientInfo.id), String(req.body.page_id || ''), req.body.after)
})));
router.post('/subscribe', wrap(async (req, res) => res.json({
  success: true,
  data: await ads.subscribe(await ads.load(req.db, req.clientInfo.id), String(req.body.page_id || '')),
  message: 'Page lead delivery enabled.'
})));
router.post('/check', wrap(async (req, res) => {
  const row = await ads.load(req.db, req.clientInfo.id);
  if (!row) throw Object.assign(Error('Save the connection first.'), {
    status: 400
  });
  const pages = [];
  for (const page of ads.settings(row).pages) {
    const identity = await ads.graph(row, page.id, {
      fields: 'id,name'
    }, 'GET', ads.pageToken(row, page.id));
    await ads.graph(row, `${page.id}/leadgen_forms`, {
      fields: 'id',
      limit: '1'
    }, 'GET', ads.pageToken(row, page.id));
    pages.push({
      id: page.id,
      name: identity.name
    });
  }
  if (!pages.length) throw Object.assign(Error('Select and save at least one Page.'), {
    status: 400
  });
  await req.db.query("UPDATE crm_integrations SET verified_at=NOW() WHERE provider='meta_ads'");
  res.json({
    success: true,
    data: {
      pages
    },
    message: 'Page and form access verified. Submit a real form test to confirm end-to-end delivery.'
  });
}));
router.post('/jobs/:id/retry', wrap(async (req, res) => {
  const row = await ads.load(req.db, req.clientInfo.id);
  if (!row?.enabled) throw Object.assign(Error('Enable auto-sync before retrying.'), {
    status: 400
  });
  await queue.retry(req.db, req.params.id);
  res.json({
    success: true,
    message: 'Lead queued for retry.'
  });
  queue.kick(req.db, req.clientInfo.id);
}));
router.post('/preview', wrap(async (req, res) => {
  if (!Array.isArray(req.body.fields) || req.body.fields.length > 100) throw Object.assign(Error('Provide up to 100 sample answers.'), {
    status: 400
  });
  const config = ads.validate(req.body.settings);
  const fields = ads.mapLead({
    field_data: req.body.fields
  }, config, String(req.body.form_id || ''));
  fields.mobile_number = require('../services/duplicateRecords').normalize(fields.mobile_number);
  res.json({
    success: true,
    data: fields,
    message: 'Mapping preview only. No CRM lead was created.'
  });
}));
module.exports = router;
