const router = require('express').Router();
const mail = require('../services/tenantMail');
router.use((req, res, next) => {
  if (Number(req.user?.role_id) !== 1) return res.status(403).json({
    message: 'Only your company Super Admin can manage email settings.'
  });
  if (!req.clientInfo?.id || !req.db) return res.status(400).json({
    message: 'Open your company workspace to configure email.'
  });
  next();
});
const wrap = fn => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    res.status(e.status || 503).json({
      success: false,
      code: e.code?.startsWith('SMTP_') ? e.code : 'SMTP_SETTINGS_UNAVAILABLE',
      message: e.status ? e.message : 'Company email settings are temporarily unavailable.'
    });
  }
};
router.get('/', wrap(async (req, res) => res.json({
  success: true,
  data: await mail.workspace(req.db)
})));
router.put('/', wrap(async (req, res) => res.json({
  success: true,
  data: await mail.save(req.db, req.body),
  message: 'Company email settings saved.'
})));
router.post('/verify', wrap(async (req, res) => res.json({
  success: true,
  data: await mail.verify(req.db),
  message: 'SMTP connection and authentication verified. Send a test to check the sender address.'
})));
router.post('/test', wrap(async (req, res) => {
  await mail.ensure(req.db);
  await mail.testEmail(req.db, String(req.body.to || '').trim());
  res.json({
    success: true,
    data: await mail.workspace(req.db),
    message: 'Your SMTP provider accepted the test email. Check the inbox or spam folder.'
  });
}));
router.post('/retry-failed', wrap(async (req, res) => {
  const queued = await mail.retryFailed(req.db);
  res.json({
    success: true,
    data: await mail.workspace(req.db),
    message: `${queued} failed automated email job(s) queued for retry. Accepted and uncertain deliveries were not replayed.`
  });
}));
module.exports = router;
