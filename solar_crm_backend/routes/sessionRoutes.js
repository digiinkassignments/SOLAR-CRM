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
async function policy(req) {
  const [[u]] = await req.db.query(
    'SELECT u.*,r.permissions FROM users u LEFT JOIN roles r ON r.id=u.role_id WHERE u.id=?',
    [req.user.id]
  );
  let permissions = [];
  try {
    permissions = Array.isArray(u.permissions) ? u.permissions : JSON.parse(u.permissions || '[]');
  } catch {}
  permissions=Array.isArray(permissions)?permissions:[];
  const admin = Number(u.role_id) === 1;
  return {
    employees: admin || permissions.includes('sessions.view_employees'),
    precise: admin || permissions.includes('sessions.view_precise'),
    revoke: admin || permissions.includes('sessions.revoke_employees'),
    branch:
      !admin && permissions.includes('sessions.branch_scoped') ? Number(u.branch_id || 0) : null,
  };
}
function output(req, s, caps) {
  const p = sessions.present(s, req.loginSession.id);
  p.can_revoke =
    p.status === 'Active' && (Number(s.user_id) === Number(req.user.id) || caps.revoke);
  if (Number(s.user_id) !== Number(req.user.id) && !caps.precise) {
    p.location = { status: s.location_reason, restricted: true, source: 'Browser geolocation' };
  }
  return p;
}
const isAdmin = (req) => Boolean(req.sessionCapabilities?.revoke);
router.use(async (req, res, next) => {
  try {
    await require('../services/sessionSecurity').ensure(req.db);
    req.sessionCapabilities = await policy(req);
    next();
  } catch (e) {
    next(e);
  }
});
router.get(
  '/',
  wrap(async (req, res) => {
    const caps = req.sessionCapabilities,
      employees = req.query.scope === 'employees';
    if (employees && (!caps.employees || caps.branch === 0))
      return res
        .status(403)
        .json({ success: false, message: 'Employee session access is not allowed in your scope.' });
    const page = Math.max(1, Math.min(100000, parseInt(req.query.page) || 1)),
      limit = [10, 20, 50, 100].includes(Number(req.query.limit)) ? Number(req.query.limit) : 20;
    const where = [
        's.tenant_key=?',
        '((s.ended_ms IS NULL AND (s.expires_ms IS NULL OR s.expires_ms>?)) OR COALESCE(s.ended_ms,s.expires_ms)>=?)',
      ],
      params = [String(req.user.client_id || 'local'), Date.now(), Date.now() - 90 * 86400000];
    if (!employees) {
      where.push('s.user_id=?');
      params.push(req.user.id);
    } else if (caps.branch !== null) {
      where.push('s.branch_id=?');
      params.push(caps.branch);
    }
    const q = req.query;
    const like = (sql, v) => {
      if (v) {
        where.push(sql + ' LIKE ?');
        params.push('%' + String(v).slice(0, 100) + '%');
      }
    };
    if (q.search) {
      where.push('(u.full_name LIKE ? OR s.browser LIKE ? OR s.ip LIKE ? OR s.locality LIKE ?)');
      params.push(...Array(4).fill('%' + String(q.search).trim().slice(0, 100) + '%'));
    }
    for (const [key, sql] of [
      ['device', 's.device'],
      ['browser', 's.browser'],
      ['os', 's.device'],
      ['ip', 's.ip'],
    ])
      like(sql, q[key]);
    if (q.location === 'available') where.push("s.location_reason='recorded'");
    if (q.location === 'unavailable') where.push("s.location_reason<>'recorded'");
    for (const [key, col] of [
      ['employee', 's.user_id'],
      ['branch', 's.branch_id'],
      ['role', 'u.role_id'],
    ])
      if (employees && q[key]) {
        where.push(col + '=?');
        params.push(Number(q[key]) || 0);
      }
    for (const [key, op] of [
      ['from', '>='],
      ['to', '<'],
    ])
      if (q[key]) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(q[key]))
          return res.status(400).json({ success: false, message: 'Invalid date range.' });
        let ms = Date.parse(q[key] + 'T00:00:00+05:30');
        if (!Number.isFinite(ms))
          return res.status(400).json({ success: false, message: 'Invalid date range.' });
        if (key === 'to') ms += 86400000;
        where.push('s.signed_in_ms' + op + '?');
        params.push(ms);
      }
    const join =
      ' FROM login_sessions s LEFT JOIN users u ON u.id=s.user_id LEFT JOIN roles r ON r.id=u.role_id WHERE ' +
      where.join(' AND ');
    const now = Date.now();
    const [[summary]] = await req.db.query(
      'SELECT COUNT(*) AS total,SUM(s.ended_ms IS NULL AND (s.expires_ms IS NULL OR s.expires_ms>?)) AS active,SUM(s.ended_ms IS NOT NULL) AS revoked,SUM(s.ended_ms IS NULL AND s.expires_ms<=?) AS expired' +
        join,
      [now, now, ...params]
    );
    const states = {
      Active: 's.ended_ms IS NULL AND (s.expires_ms IS NULL OR s.expires_ms>?)',
      Expired: 's.ended_ms IS NULL AND s.expires_ms<=?',
      Revoked: 's.ended_ms IS NOT NULL',
      'Signed out': "s.end_reason='logout'",
    };
    let tail = '';
    if (states[q.status]) {
      tail = ' AND ' + states[q.status];
      if (['Active', 'Expired'].includes(q.status)) params.push(now);
    }
    const [[count]] = await req.db.query('SELECT COUNT(*) AS total' + join + tail, params);
    const sort =
      {
        oldest: 's.signed_in_ms ASC',
        active: 's.last_active_ms DESC',
        newest: 's.signed_in_ms DESC',
      }[q.sort] || 's.signed_in_ms DESC';
    const [rows] = await req.db.query(
      'SELECT s.*,u.full_name,r.role_name' +
        join +
        tail +
        ' ORDER BY ' +
        sort +
        ',s.id DESC LIMIT ? OFFSET ?',
      [...params, limit, (page - 1) * limit]
    );
    const lookupWhere = ['s.tenant_key=?'],
      lookupParams = [String(req.user.client_id || 'local')];
    if (!employees) {
      lookupWhere.push('s.user_id=?');
      lookupParams.push(req.user.id);
    } else if (caps.branch !== null) {
      lookupWhere.push('s.branch_id=?');
      lookupParams.push(caps.branch);
    }
    const [options] = await req.db.query(
      'SELECT DISTINCT s.user_id,u.full_name,u.role_id,r.role_name,s.branch_id,s.branch_label FROM login_sessions s LEFT JOIN users u ON u.id=s.user_id LEFT JOIN roles r ON r.id=u.role_id WHERE ' +
        lookupWhere.join(' AND ') +
        ' LIMIT 500',
      lookupParams
    );
    res.json({
      success: true,
      data: rows.map((s) => output(req, s, caps)),
      total: Number(count.total),
      summary: Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, Number(v || 0)])),
      capabilities: caps,
      options,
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
        (isAdmin(req) && req.sessionCapabilities.employees
          ? req.sessionCapabilities.branch !== null
            ? ' AND branch_id=?'
            : ''
          : ' AND user_id=?'),
      [
        Date.now(),
        req.user.id,
        req.params.id,
        String(req.user.client_id || 'local'),
        ...(isAdmin(req) && req.sessionCapabilities.employees
          ? req.sessionCapabilities.branch !== null
            ? [req.sessionCapabilities.branch]
            : []
          : [req.user.id]),
      ]
    );
    if (!result.affectedRows)
      return res.status(404).json({ success: false, message: 'Active session not found.' });
    res.json({ success: true });
  })
);
module.exports = router;
