const jwt = require('jsonwebtoken');
const sessions = require('../services/loginSessions');
module.exports = async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !req.originalUrl.startsWith('/api/')) return next();
  const p = req.originalUrl.split('?')[0];
  // Platform administration has its own JWT secret and authentication middleware.
  if (p.startsWith('/api/superadmin/')) return next();
  if (
    /^\/api\/auth\/(login|forgot-password|reset-password|tenant-info)$/.test(p) ||
    /^\/api\/(public|enquiry|integrations\/webhooks)(\/|$)/.test(p) ||
    /^\/api\/(quotations|invoices)\/public(?:\/|$)/.test(p)
  )
    return next();
  let claims;
  try {
    claims = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res
      .status(401)
      .json({
        success: false,
        code: 'SESSION_ENDED',
        message: 'Invalid or expired session. Please sign in again.',
      });
  }
  try {
    await sessions.validate(req, claims, token);
    req.sessionValidated = true;
    next();
  } catch (e) {
    return res
      .status(e.status || 503)
      .json({
        success: false,
        code: e.code,
        message: e.status ? e.message : 'Session verification unavailable. Please retry.',
      });
  }
};
