const router = require('express').Router();
const { verifyToken } = require('../middleware/authMiddleware');
const sessions = require('../services/loginSessions');
router.use(verifyToken);
router.use((req, res, next) =>
  req.sessionUser
    ? next()
    : res.status(403).json({ success: false, message: 'A CRM user session is required.' })
);
const wrap = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    next(e);
  }
};
const isAdmin = (req) => Number(req.sessionUser.role_id) === 1;
router.get(
  '/',
  wrap(async (req, res) => {
    const employees = req.query.scope === 'employees';
    if (employees && !isAdmin(req))
      return res.status(403).json({ success: false, message: 'Administrator access required.' });
    const page = Math.max(1, Math.min(100000, parseInt(req.query.page) || 1)),
      limit = 20;
    const where = ['s.tenant_key=?'],
      params = [String(req.user.client_id || 'local')];
    if (!employees) {
      where.push('s.user_id=?');
      params.push(req.user.id);
    }
    const search = String(req.query.search || '')
      .trim()
      .slice(0, 100);
    if (search) {
      where.push('(u.full_name LIKE ? OR s.browser LIKE ? OR s.ip LIKE ?)');
      params.push(...Array(3).fill(`%${search}%`));
    }
    const states = {
      Active: 's.ended_ms IS NULL AND (s.expires_ms IS NULL OR s.expires_ms>?)',
      Expired: 's.ended_ms IS NULL AND s.expires_ms<=?',
      Revoked: "s.ended_ms IS NOT NULL AND s.end_reason<>'logout'",
      'Signed out': "s.end_reason='logout'",
    };
    if (Object.hasOwn(states, req.query.status)) {
      where.push(states[req.query.status]);
      if (['Active', 'Expired'].includes(req.query.status)) params.push(Date.now());
    }
    const from =
      'FROM login_sessions s LEFT JOIN users u ON u.id=s.user_id LEFT JOIN roles r ON r.id=u.role_id WHERE ' +
      where.join(' AND ');
    const [[count]] = await req.db.query('SELECT COUNT(*) AS total ' + from, params);
    const [rows] = await req.db.query(
      'SELECT s.*,u.full_name,r.role_name ' +
        from +
        ' ORDER BY s.signed_in_ms DESC,s.id DESC LIMIT ? OFFSET ?',
      [...params, limit, (page - 1) * limit]
    );
    res.json({
      success: true,
      data: rows.map((s) => sessions.present(s, req.loginSession.id)),
      total: Number(count.total),
      page,
      limit,
    });
  })
);
router.get(
  '/current',
  wrap(async (req, res) =>
    res.json({ success: true, data: sessions.present(req.loginSession, req.loginSession.id) })
  )
);
router.post(
  '/logout',
  wrap(async (req, res) => {
    await req.db.query(
      "UPDATE login_sessions SET ended_ms=?,ended_by=?,end_reason='logout' WHERE id=? AND user_id=? AND ended_ms IS NULL",
      [Date.now(), req.user.id, req.loginSession.id, req.user.id]
    );
    res.json({ success: true });
  })
);
router.post(
  '/revoke-all',
  wrap(async (req, res) => {
    await req.db.query(
      'INSERT INTO login_session_revocations(user_id,legacy_cutoff_ms) VALUES (?,?) ON DUPLICATE KEY UPDATE legacy_cutoff_ms=VALUES(legacy_cutoff_ms)',
      [req.user.id, Date.now()]
    );
    await req.db.query(
      "UPDATE login_sessions SET ended_ms=?,ended_by=?,end_reason='revoked' WHERE user_id=? AND tenant_key=? AND ended_ms IS NULL",
      [Date.now(), req.user.id, req.user.id, String(req.user.client_id || 'local')]
    );
    res.json({ success: true });
  })
);
router.post(
  '/:id/revoke',
  wrap(async (req, res) => {
    const [result] = await req.db.query(
      "UPDATE login_sessions SET ended_ms=?,ended_by=?,end_reason='revoked' WHERE id=? AND tenant_key=? AND ended_ms IS NULL" +
        (isAdmin(req) ? '' : ' AND user_id=?'),
      [
        Date.now(),
        req.user.id,
        req.params.id,
        String(req.user.client_id || 'local'),
        ...(isAdmin(req) ? [] : [req.user.id]),
      ]
    );
    if (!result.affectedRows)
      return res.status(404).json({ success: false, message: 'Active session not found.' });
    res.json({ success: true });
  })
);
module.exports = router;
