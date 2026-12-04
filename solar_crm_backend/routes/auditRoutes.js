const router = require('express').Router();
const { verifyToken } = require('../middleware/authMiddleware');
const ledger = require('../services/auditLedger');
router.use(verifyToken);
router.use((req, res, next) =>
  Number(req.sessionUser?.role_id) === 1
    ? next()
    : res
        .status(403)
        .json({ success: false, message: 'Audit activity is restricted to company admins.' })
);
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
router.use(require('./auditRecordRoutes'));
function filters(q) {
  const clauses = ['1=1'],
    values = [];
  for (const key of ['module', 'outcome', 'method'])
    if (q[key]) {
      clauses.push('e.`' + key + '`=?');
      values.push(String(q[key]).slice(0, 100));
    }
  if (q.actor) {
    clauses.push('e.actor_id=?');
    const actor = Number(q.actor);
    if (!Number.isSafeInteger(actor) || actor < 1)
      throw Object.assign(new Error('Choose a valid employee.'), { status: 400 });
    values.push(actor);
  }
  for (const [key, op, suffix] of [
    ['from', '>=', 'T00:00:00+05:30'],
    ['to', '<', 'T00:00:00+05:30'],
  ])
    if (q[key]) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(q[key]) || !Number.isFinite(Date.parse(q[key] + suffix)))
        throw Object.assign(new Error('Choose a valid date.'), { status: 400 });
      clauses.push('e.occurred_ms' + op + '?');
      values.push(Date.parse(q[key] + suffix) + (key === 'to' ? 86400000 : 0));
    }
  if (q.search) {
    clauses.push(
      '(e.actor_name LIKE ? OR e.action LIKE ? OR e.resource_id LIKE ? OR e.request_id LIKE ? OR e.route LIKE ?)'
    );
    const term =
      '%' +
      String(q.search)
        .slice(0, 160)
        .replace(/[\\%_]/g, '\\$&') +
      '%';
    values.push(term, term, term, term, term);
  }
  return { where: clauses.join(' AND '), values };
}
const columns =
  'e.id,e.request_id,e.occurred_ms,e.completed_ms,e.actor_id,e.actor_name,e.actor_role,e.module,e.action,e.method,e.route,e.resource_id,e.outcome,e.http_status,e.ip_address,e.duration_ms';
router.get(
  '/',
  wrap(async (req, res) => {
    await ledger.ensure(req.db);
    const f = filters(req.query),
      page = Math.max(1, Math.min(100000, parseInt(req.query.page) || 1)),
      limit = [10, 20, 50, 100].includes(Number(req.query.limit)) ? Number(req.query.limit) : 20;
    const [[counts]] = await req.db.query(
      `SELECT COUNT(*) AS total,SUM(outcome='Success') AS successful,SUM(outcome='Failed') AS failed,SUM(outcome IN ('Pending','Interrupted')) AS pending,COUNT(DISTINCT actor_id) AS actors FROM crm_audit_events e WHERE ${f.where}`,
      f.values
    );
    const [rows] = await req.db.query(
      `SELECT ${columns} FROM crm_audit_events e WHERE ${f.where} ORDER BY e.id DESC LIMIT ? OFFSET ?`,
      [...f.values, limit, (page - 1) * limit]
    );
    const [modules] = await req.db.query(
      'SELECT DISTINCT module FROM crm_audit_events ORDER BY module'
    );
    const [actors] = await req.db.query(
      'SELECT actor_id AS id,MAX(actor_name) AS name FROM crm_audit_events WHERE actor_id IS NOT NULL GROUP BY actor_id ORDER BY name'
    );
    res.set('Cache-Control', 'no-store').json({
      success: true,
      rows,
      summary: counts,
      page,
      limit,
      total: Number(counts.total),
      modules: modules.map((x) => x.module),
      actors,
    });
  })
);
router.get(
  '/export',
  wrap(async (req, res) => {
    await ledger.ensure(req.db);
    const f = filters(req.query);
    const [rows] = await req.db.query(
      `SELECT ${columns} FROM crm_audit_events e WHERE ${f.where} ORDER BY e.id DESC LIMIT 10001`,
      f.values
    );
    if (rows.length > 10000)
      return res.status(400).json({
        success: false,
        message: 'Export is limited to 10,000 records. Narrow the date range or filters.',
      });
    const headers = [
      'id',
      'request_id',
      'occurred_ms',
      'actor_name',
      'actor_id',
      'actor_role',
      'module',
      'action',
      'method',
      'route',
      'resource_id',
      'outcome',
      'http_status',
      'ip_address',
      'duration_ms',
    ];
    const cell = (v) =>
      '"' +
      String(v ?? '')
        .replace(/^[\s=+@-]/, "'$&")
        .replace(/"/g, '""') +
      '"';
    const csv = [
      headers.join(','),
      ...rows.map((row) =>
        headers
          .map((k) =>
            cell(
              k === 'occurred_ms'
                ? new Intl.DateTimeFormat('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                  }).format(new Date(Number(row[k])))
                : row[k]
            )
          )
          .join(',')
      ),
    ].join('\r\n');
    res
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="audit-activity.csv"',
        'Cache-Control': 'no-store',
      })
      .send('\uFEFF' + csv);
  })
);
router.get(
  '/:id',
  wrap(async (req, res) => {
    if (!/^\d+$/.test(req.params.id))
      return res.status(400).json({ success: false, message: 'Invalid event reference.' });
    await ledger.ensure(req.db);
    const [[row]] = await req.db.query('SELECT * FROM crm_audit_events WHERE id=?', [
      req.params.id,
    ]);
    if (!row) return res.status(404).json({ success: false, message: 'Audit event not found.' });
    if (typeof row.details === 'string') row.details = JSON.parse(row.details);
    res.set('Cache-Control', 'no-store').json({ success: true, event: row });
  })
);
router.use((err, req, res, next) => {
  if (err.status) return res.status(err.status).json({ success: false, message: err.message });
  next(err);
});
module.exports = router;
