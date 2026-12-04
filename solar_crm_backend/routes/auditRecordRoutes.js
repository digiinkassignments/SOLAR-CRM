const router = require('express').Router();
const dbAudit = require('../services/auditDatabase');
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const base = `FROM crm_audit_rows r LEFT JOIN crm_audit_events a ON a.request_id=r.request_id`;
const actorId = 'COALESCE(r.actor_id,a.actor_id)',
  actorName = "COALESCE(r.actor_name,a.actor_name,'Database / background')";
const columns = `r.id,r.request_id,r.occurred_ms,r.occurred_ms AS completed_ms,${actorId} AS actor_id,${actorName} AS actor_name,COALESCE(r.actor_role,a.actor_role) AS actor_role,r.table_name AS module,CONCAT(r.operation,' ',r.table_name) AS action,'DB' AS method,r.table_name AS route,r.record_key AS resource_id,'Success' AS outcome,NULL AS http_status,a.ip_address,NULL AS duration_ms`;
function filters(q) {
  const where = ['1=1'],
    values = [];
  if (q.operation) {
    where.push('r.operation=?');
    values.push(String(q.operation));
  }
  if (q.module) {
    where.push('r.table_name=?');
    values.push(String(q.module));
  }
  if (q.actor) {
    const id = Number(q.actor);
    if (!Number.isSafeInteger(id) || id < 1)
      throw Object.assign(Error('Choose a valid employee.'), { status: 400 });
    where.push(actorId + '=?');
    values.push(id);
  }
  if (q.outcome && q.outcome !== 'Success') where.push('1=0');
  for (const [key, op, extra] of [
    ['from', '>=', 0],
    ['to', '<', 86400000],
  ])
    if (q[key]) {
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(q[key]) ||
        !Number.isFinite(Date.parse(q[key] + 'T00:00:00+05:30'))
      )
        throw Object.assign(Error('Choose a valid date.'), { status: 400 });
      where.push('r.occurred_ms' + op + '?');
      values.push(Date.parse(q[key] + 'T00:00:00+05:30') + extra);
    }
  if (q.search) {
    const s =
      '%' +
      String(q.search)
        .slice(0, 160)
        .replace(/[\\%_]/g, '\\$&') +
      '%';
    where.push(
      `(${actorName} LIKE ? OR r.table_name LIKE ? OR r.operation LIKE ? OR r.record_key LIKE ? OR r.request_id LIKE ?)`
    );
    values.push(s, s, s, s, s);
  }
  return { where: where.join(' AND '), values };
}
router.get(
  '/coverage',
  wrap(async (req, res) => {
    const [tables] = await req.db.query(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' AND LEFT(TABLE_NAME,10)<>'crm_audit_'"
    );
    const [registered] = await req.db.query('SELECT * FROM crm_audit_coverage');
    const [triggers] = await req.db.query(
      'SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()'
    );
    const names = new Set(triggers.map((t) => t.TRIGGER_NAME));
    const rows = tables.map((t) => {
      const c = registered.find((r) => r.table_name === t.TABLE_NAME);
      const covered =
        c?.state === 'Covered' &&
        ['INSERT', 'UPDATE', 'DELETE'].every((op) =>
          names.has(dbAudit.triggerName(t.TABLE_NAME, op))
        );
      return {
        table: t.TABLE_NAME,
        state: covered ? 'Covered' : 'Gap',
        checked_ms: c?.checked_ms || null,
        error_code: c?.error_code || null,
      };
    });
    res.set('Cache-Control', 'no-store').json({
      success: true,
      total: rows.length,
      covered: rows.filter((r) => r.state === 'Covered').length,
      gaps: rows.filter((r) => r.state !== 'Covered'),
      rows,
    });
  })
);
router.post(
  '/coverage/refresh',
  wrap(async (req, res) => {
    const result = await dbAudit.install(req.db);
    res.json({ success: true, ...result });
  })
);
router.get(
  '/records',
  wrap(async (req, res) => {
    const f = filters(req.query),
      page = Math.max(1, Math.min(100000, parseInt(req.query.page) || 1)),
      limit = [10, 20, 50, 100].includes(Number(req.query.limit)) ? Number(req.query.limit) : 20;
    const [[summary]] = await req.db.query(
      `SELECT COUNT(*) AS total,COUNT(*) AS successful,0 AS failed,0 AS pending,COUNT(DISTINCT ${actorId}) AS actors,COUNT(DISTINCT r.table_name) AS resources ${base} WHERE ${f.where}`,
      f.values
    );
    const [rows] = await req.db.query(
      `SELECT ${columns} ${base} WHERE ${f.where} ORDER BY r.id DESC LIMIT ? OFFSET ?`,
      [...f.values, limit, (page - 1) * limit]
    );
    const [modules] = await req.db.query(
      'SELECT DISTINCT table_name AS module FROM crm_audit_rows ORDER BY table_name'
    );
    const [actors] = await req.db.query(
      `SELECT ${actorId} AS id,MAX(${actorName}) AS name ${base} WHERE ${actorId} IS NOT NULL GROUP BY ${actorId} ORDER BY name`
    );
    res.set('Cache-Control', 'no-store').json({
      success: true,
      rows,
      summary,
      total: Number(summary.total),
      page,
      limit,
      modules: modules.map((r) => r.module),
      actors,
    });
  })
);
router.get(
  '/records/export',
  wrap(async (req, res) => {
    const f = filters(req.query),
      [rows] = await req.db.query(
        `SELECT ${columns} ${base} WHERE ${f.where} ORDER BY r.id DESC LIMIT 10001`,
        f.values
      );
    if (rows.length > 10000)
      return res
        .status(400)
        .json({ success: false, message: 'Limit is 10,000 records. Narrow the filters.' });
    const fields = [
      'id',
      'request_id',
      'occurred_ms',
      'actor_id',
      'actor_name',
      'module',
      'action',
      'resource_id',
      'outcome',
    ];
    const cell = (v) =>
      '"' +
      String(v ?? '')
        .replace(/^[\s=+@-]/, "'$&")
        .replace(/"/g, '""') +
      '"';
    const csv = [
      fields.join(','),
      ...rows.map((r) =>
        fields
          .map((k) =>
            cell(
              k === 'occurred_ms'
                ? new Intl.DateTimeFormat('en-IN', {
                    timeZone: 'Asia/Kolkata',
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                  }).format(new Date(Number(r[k])))
                : r[k]
            )
          )
          .join(',')
      ),
    ].join('\r\n');
    res
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="audit-record-changes.csv"',
        'Cache-Control': 'no-store',
      })
      .send('\uFEFF' + csv);
  })
);
router.get(
  '/records/:id',
  wrap(async (req, res) => {
    if (!/^\d+$/.test(req.params.id))
      return res.status(400).json({ success: false, message: 'Invalid change reference.' });
    const [[row]] = await req.db.query(
      `SELECT ${columns},r.old_values,r.new_values,r.changed_fields,r.database_user,r.connection_id,a.details AS request_details ${base} WHERE r.id=?`,
      [req.params.id]
    );
    if (!row) return res.status(404).json({ success: false, message: 'Change not found.' });
    const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
    const old = parse(row.old_values),
      next = parse(row.new_values),
      changed = parse(row.changed_fields) || [];
    row.row_change = true;
    row.details = {
      submitted: {
        table: row.module,
        record: row.resource_id,
        operation: row.action,
        database_user: row.database_user,
        connection_id: row.connection_id,
      },
      before: old,
      after: next,
      request_fields: parse(row.request_details)?.submitted || null,
      changes: changed.map((field) => ({
        field,
        before: old?.[field] ?? null,
        after: next?.[field] ?? null,
      })),
      capture:
        'Committed database row change. Bulk operations produce one change per affected row. Sensitive/structured values are redacted; changed field names remain visible.',
    };
    delete row.old_values;
    delete row.new_values;
    delete row.changed_fields;
    delete row.request_details;
    res.set('Cache-Control', 'no-store').json({ success: true, event: row });
  })
);
module.exports = router;
