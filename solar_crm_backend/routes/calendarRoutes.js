const router = require('express').Router();
const { verifyToken } = require('../middleware/authMiddleware');
const core = require('../services/calendar/core'),
  schedule = require('../services/calendar/schedule');
const wrap = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (e) {
    if (e.status) return res.status(e.status).json({ success: false, message: e.message });
    next(e);
  }
};
router.use(verifyToken, async (req, res, next) => {
  try {
    if (!req.sessionUser) core.fail('A CRM user session is required.', 403);
    req.calendarUser = await core.identity(req.db, req.user);
    await core.ensure(req.db);
    next();
  } catch (e) {
    next(e);
  }
});
function origin(req) {
  const host = req.hostname;
  if (/^[a-z0-9-]+\.(solops\.cloud|solarcrm\.com|digiinksolutions\.com)$/i.test(host))
    return 'https://' + host;
  const local = req.get('origin');
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(local || '')) return local;
  return 'http://localhost:5173';
}
router.get(
  '/employees',
  wrap(async (req, res) => {
    if (Number(req.calendarUser.role_id) !== 1) core.fail('Admin access required.', 403);
    const [rows] = await req.db.query(
      "SELECT id,full_name FROM users WHERE is_deleted=0 AND status='Active' ORDER BY full_name"
    );
    res.json({ success: true, data: rows });
  })
);
router.get(
  '/guests',
  wrap(async (req, res) => {
    const q = String(req.query.q || '')
        .trim()
        .slice(0, 80),
      kind = String(req.query.kind || 'employee');
    if (!['employee', 'lead', 'customer'].includes(kind)) core.fail('Choose a guest type.');
    if (!q) return res.json({ success: true, data: [] });
    let rows;
    if (kind === 'employee')
      [rows] = await req.db.query(
        "SELECT id,full_name AS name,email FROM users WHERE is_deleted=0 AND status='Active' AND (full_name LIKE ? OR email LIKE ?) ORDER BY full_name LIMIT 20",
        ['%' + q + '%', '%' + q + '%']
      );
    else {
      const [scope, params] = core.entityScope(req.calendarUser, 'a', kind);
      [rows] = await req.db.query(
        `SELECT id,customer_name AS name,email FROM ${kind === 'lead' ? 'leads' : 'customers'} a WHERE a.is_deleted=0 AND ${scope} AND (a.customer_name LIKE ? OR a.email LIKE ?) ORDER BY a.customer_name LIMIT 20`,
        [...params, '%' + q + '%', '%' + q + '%']
      );
    }
    res.json({ success: true, data: rows.map((r) => ({ ...r, kind })) });
  })
);
router.get(
  '/schedule',
  wrap(async (req, res) => {
    const selected = await core.target(req.db, req.calendarUser, req.query.employee_id);
    res.json({
      success: true,
      ...(await schedule.schedule(
        req.db,
        req.calendarUser,
        selected,
        req.query.from,
        req.query.to
      )),
    });
  })
);
router.post(
  '/events',
  wrap(async (req, res) => {
    const id = await core.save(req.db, req.calendarUser, req.body, null, origin(req));
    res
      .status(201)
      .json({ success: true, data: core.present(await core.event(req.db, id, req.calendarUser)) });
  })
);
router.get(
  '/events/:id',
  wrap(async (req, res) => {
    const row = await core.event(req.db, req.params.id, req.calendarUser);
    const [jobs] = await req.db.query(
      'SELECT channel,state,COUNT(*) AS total FROM crm_calendar_jobs WHERE event_id=? AND event_version=? GROUP BY channel,state',
      [row.id, row.version]
    );
    res.json({ success: true, data: { ...core.present(row), delivery: jobs } });
  })
);
router.put(
  '/events/:id',
  wrap(async (req, res) => {
    const id = await core.save(req.db, req.calendarUser, req.body, req.params.id, origin(req));
    res.json({ success: true, data: core.present(await core.event(req.db, id, req.calendarUser)) });
  })
);
router.post(
  '/events/:id/cancel',
  wrap(async (req, res) => {
    await core.cancel(req.db, req.calendarUser, req.params.id, req.body.version, origin(req));
    res.json({ success: true });
  })
);
router.post(
  '/events/:id/retry',
  wrap(async (req, res) => {
    const row = await core.event(req.db, req.params.id, req.calendarUser);
    if (!row.can_edit) core.fail('Organizer or Admin access required.', 403);
    await req.db.query(
      "UPDATE crm_calendar_jobs SET state='queued',attempts=0,available_ms=?,last_error=NULL WHERE event_id=? AND event_version=? AND channel='email' AND state='failed'",
      [Date.now(), row.id, row.version]
    );
    res.json({ success: true });
  })
);
router.post(
  '/followups/:id/complete',
  wrap(async (req, res) => {
    await schedule.complete(req.db, req.calendarUser, req.params.id, req.body.scheduled_at);
    res.json({ success: true });
  })
);
const tasks = require('../services/calendar/tasks');
router.get(
  '/tasks/:id',
  wrap(async (req, res) => {
    await tasks.ensure(req.db);
    res.json({ success: true, data: await tasks.get(req.db, req.calendarUser, req.params.id) });
  })
);
router.put(
  '/tasks/:id/checklist',
  wrap(async (req, res) => {
    await tasks.ensure(req.db);
    await tasks.save(req.db, req.calendarUser, req.params.id, req.body);
    res.json({ success: true });
  })
);
module.exports = router;
