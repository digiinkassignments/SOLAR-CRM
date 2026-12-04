const { randomUUID } = require('node:crypto');
const ready = new WeakMap();
const SECRET =
  /password|passwd|secret|token|authorization|cookie|otp|credential|api.?key|webhook.?key|client.?key|verification.?code|reset.?code|security.?code|^pin$|^html$|html_body|text_body|message_body|email_body|raw_headers|private.?key|access.?key|refresh.?hash|device.?hash|passphrase|smtp|bank|ifsc|aadh?aar|pan_number|signature|latitude|longitude|location|base64|recovery|^code$|file_url|document_url|image|photo|attachment|certificate_url|url$|link$|hash$/i;
function clean(value, depth = 0, budget = { left: 48000 }) {
  if (depth > 5) return '[Depth limited]';
  if (budget.left <= 0) return '[Size limited]';
  budget.left -= 16;
  if (value == null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') {
    if (/^\s*[\[{]/.test(value)) {
      try {
        return clean(JSON.parse(value), depth + 1, budget);
      } catch {}
    }
    const limited = value.slice(0, Math.min(1500, Math.max(0, budget.left)));
    budget.left -= limited.length;
    return limited + (limited.length < value.length ? ' [truncated]' : '');
  }
  if (Buffer.isBuffer(value)) return '[Binary omitted]';
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => clean(v, depth + 1, budget));
  const out = {};
  for (const [key, v] of Object.entries(value).slice(0, 150)) {
    if (SECRET.test(key)) {
      out[key] = '[Redacted]';
      continue;
    }
    if (budget.left <= 0) {
      out._capture = 'Remaining fields omitted: size limit';
      break;
    }
    if (/^[a-zA-Z][a-zA-Z0-9_ -]{0,100}$/.test(key)) out[key] = clean(v, depth + 1, budget);
  }
  return out;
}
async function ensure(db) {
  if (!ready.has(db))
    ready.set(
      db,
      db
        .query(
          `CREATE TABLE IF NOT EXISTS crm_audit_events (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, request_id CHAR(36) NOT NULL UNIQUE,
    occurred_ms BIGINT NOT NULL, completed_ms BIGINT NULL, actor_id BIGINT NULL,
    actor_name VARCHAR(160) NULL, actor_role VARCHAR(100) NULL,
    module VARCHAR(80) NOT NULL, action VARCHAR(180) NOT NULL, method VARCHAR(10) NOT NULL,
    route VARCHAR(500) NOT NULL, resource_id VARCHAR(100) NULL,
    outcome VARCHAR(20) NOT NULL DEFAULT 'Pending', http_status INT NULL,
    ip_address VARCHAR(80) NULL, user_agent VARCHAR(500) NULL, duration_ms INT NULL,
    details JSON NULL, INDEX audit_time(occurred_ms,id), INDEX audit_actor(actor_id,id),
    INDEX audit_module(module,id), INDEX audit_outcome(outcome,id)
  ) ENGINE=InnoDB`
        )
        .catch((e) => {
          ready.delete(db);
          throw e;
        })
    );
  return ready.get(db);
}
const SOURCES = {
  leads: 'leads',
  customers: 'customers',
  quotations: 'quotations',
  invoices: 'invoices',
  projects: 'projects',
  users: 'users',
  roles: 'roles',
  loans: 'solar_loans',
  surveys: 'site_surveys',
  'amc-plans': 'company_amc_plans',
};
function target(path, body = {}) {
  const parts = path.split('/').filter(Boolean).slice(1),
    module = parts[0] || 'unknown';
  let table = SOURCES[module],
    id = parts[1];
  let key = 'id';
  if (module === 'stock' && parts[1] === 'items') {
    table = 'stock_items';
    id = parts[2];
  }
  if (module === 'calendar' && parts[1] === 'events') {
    table = 'crm_calendar_events';
    id = parts[2];
  }
  if (module === 'sales-workflow' && parts[1] === 'leads') {
    table = 'leads';
    id = parts[2];
  }
  if (module === 'field-work' && parts[1] === 'tasks') {
    table = 'crm_field_tasks';
    id = parts[2];
  }
  if (module === 'calendar' && parts[1] === 'tasks') {
    table = 'crm_field_tasks';
    id = parts[2];
  }
  if (module === 'calendar' && parts[1] === 'followups') {
    table = 'lead_followups';
    id = parts[2];
  }
  if (module === 'stock' && ['transactions', 'quick-scan-in'].includes(parts[1])) {
    table = 'stock_items';
    id = body.item_id;
  }
  if (module === 'settings') {
    table =
      parts[1] === 'lead-alerts'
        ? 'crm_lead_alert_settings'
        : !parts[1] || parts[1] === 'logo'
          ? 'settings'
          : null;
    id = table ? '1' : null;
    if (
      parts[1] === 'gst-rules' &&
      ['Commercial', 'Residential', 'Industrial'].includes(parts[2])
    ) {
      table = 'crm_customer_type_gst_rules';
      key = 'customer_type';
      id = parts[2];
    }
  }
  if (module === 'sales-workflow' && parts[1] === 'settings') {
    table = 'crm_workflow_settings';
    id = '1';
  }
  if (module === 'profile') {
    table = 'users';
    id = null;
  }
  if (key === 'id' && !/^(\d+|[a-f0-9]{8}-[a-f0-9-]{27})$/i.test(id || '')) id = null;
  const rawIds =
    body?.ids || body?.lead_ids || body?.customer_ids || body?.quotation_ids || body?.invoice_ids;
  const ids = Array.isArray(rawIds)
    ? rawIds
        .filter((v) => /^\d+$/.test(String(v)))
        .slice(0, 100)
        .map(String)
    : [];
  return { module, table, id, key, ids };
}
async function snapshot(db, t) {
  if (!t.table || (!t.id && !t.ids?.length)) return null;
  try {
    if (!t.id && t.ids?.length) {
      const [rows] = await db.query(
        'SELECT * FROM `' +
          t.table +
          '` WHERE id IN (' +
          t.ids.map(() => '?').join(',') +
          ') ORDER BY id',
        t.ids
      );
      return Object.fromEntries(rows.map((r) => ['record_' + r.id, clean(r)]));
    }
    const [rows] = await db.query(
      'SELECT * FROM `' + t.table + '` WHERE `' + t.key + '`=? LIMIT 1',
      [t.id]
    );
    return rows[0] ? clean(rows[0]) : null;
  } catch (e) {
    if (['ER_NO_SUCH_TABLE', 'ER_BAD_FIELD_ERROR'].includes(e.code)) return null;
    throw e;
  }
}
function diff(before, after) {
  const fields = [];
  for (const key of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    if (SECRET.test(key)) continue;
    if (JSON.stringify(before?.[key] ?? null) !== JSON.stringify(after?.[key] ?? null))
      fields.push({ field: key, before: before?.[key] ?? null, after: after?.[key] ?? null });
  }
  return fields;
}
function selected(req) {
  const path = req.originalUrl.split('?')[0];
  if (!path.startsWith('/api/') || path.startsWith('/api/superadmin')) return false;
  if (path === '/api/auth/refresh' || path === '/api/auth/sessions/current') return false;
  if(req.method==='GET'&&(path.startsWith('/api/notifications')||(/^\/api\/audit(?:\/(records|coverage))?$/.test(path))))return false;
  return !['HEAD','OPTIONS'].includes(req.method);
}
function actionLabel(method, path, module) {
  if (path === '/api/auth/login') return 'Account sign-in';
  if (path.includes('logout')) return 'Account sign-out';
  const parts = path
    .split('/')
    .filter(Boolean)
    .slice(2)
    .filter((p) => !/^\d+$/.test(p) && p !== ':id');
  const verb =
    method === 'DELETE'
      ? 'Delete / archive'
      : method === 'GET'
        ? 'View / export'
        : method === 'POST'
          ? 'Create / perform'
          : 'Update';
  return (
    verb +
    ' ' +
    module.replace(/[-_]/g, ' ') +
    (parts.length ? ' · ' + parts.join(' / ').replace(/[-_]/g, ' ') : '')
  ).slice(0, 180);
}
// A durable Pending entry precedes the business handler. Completion is separately
// recorded: interrupted requests remain visibly Pending instead of claiming success.
async function middleware(req, res, next) {
  if (!selected(req)) return next();
  const db = req.db,
    rawPath = req.originalUrl.split('?')[0],
    path = rawPath
      .split('/')
      .map((p, i, parts) =>
        p.length > 36 || p.includes('@') || ['public', 'reset-password'].includes(parts[i - 1])
          ? '[private-reference]'
          : p
      )
      .join('/'),
    t = target(rawPath, req.body),
    started = Date.now(),
    requestId = req.auditRequestId || randomUUID();
  req.auditRequestId = requestId;
  res.setHeader('X-Request-ID', requestId);
  let eventId,
    before = null,
    responseInfo = {};
  try {
    await ensure(db);
    // This middleware runs before authentication; never use submitted IDs as actors.
    const [insert] = await db.query(
      `INSERT INTO crm_audit_events(request_id,occurred_ms,module,action,method,route,resource_id,ip_address,user_agent,details) VALUES(?,?,?,?,?,?,?,?,?,?)`,
      [
        requestId,
        started,
        t.module,
        actionLabel(req.method, path, t.module),
        req.method,
        path.slice(0, 500),
        t.id,
        String(req.ip || '').slice(0, 80),
        String(req.get('user-agent') || '').slice(0, 500),
        JSON.stringify({
          submitted: clean(req.body || {}),
          capture: 'HTTP action; field snapshots available for supported single-record operations.',
        }),
      ]
    );
    eventId = insert.insertId;
  } catch (e) {
    console.error('Audit start unavailable:', e.code || 'AUDIT_WRITE_FAILED');
  }
  // Snapshot after the session guard verified identity, but before handler mutation.
  req.captureAuditBefore = async () => {
    if (req.sessionUser)
      try {
        if (t.module === 'profile') t.id = String(req.sessionUser.id);
        before = await snapshot(db, t);
      } catch (e) {
        responseInfo.snapshot_error = e.code || 'UNAVAILABLE';
      }
  };
  const json = res.json;
  res.json = function (payload) {
    responseInfo.success = payload?.success;
    // Only server-confirmed login responses can identify a newly signed-in actor.
    if (path === '/api/auth/login' && payload?.success === true && payload?.user)
      responseInfo.loginActor = {
        id: payload.user.id,
        name: payload.user.full_name,
        role: payload.user.role_id,
      };
    const created =
      payload?.id ||
      payload?.data?.id ||
      payload?.quotation?.id ||
      payload?.invoice?.id ||
      payload?.customer?.id ||
      payload?.project?.id;
    if (!t.id && /^(\d+|[a-f0-9]{8}-[a-f0-9-]{27})$/i.test(String(created || '')))
      t.id = String(created);
    return json.call(this, payload);
  };
  let finished = false;
  const complete = async (aborted) => {
    if (finished || !eventId) return;
    finished = true;
    try {
      const u = req.sessionUser || responseInfo.loginActor;
      const after = u ? await snapshot(db, t) : null;
      const outcome = aborted
        ? 'Interrupted'
        : res.statusCode >= 400 || responseInfo.success === false
          ? 'Failed'
          : 'Success';
      const details = {
        submitted: clean(req.body || {}),
        before,
        after,
        changes: diff(before, after),
        files: req.file
          ? [{ field: req.file.fieldname, size: req.file.size, mimetype: req.file.mimetype }]
          : req.files
            ? {
                count: Array.isArray(req.files)
                  ? req.files.length
                  : Object.values(req.files).flat().length,
              }
            : null,
        capture:
          'HTTP action. Snapshots cover supported single-record endpoints; bulk/subresource changes use submitted fields. Not a database transaction proof.',
        snapshot_error: responseInfo.snapshot_error || null,
      };
      await db.query(
        `UPDATE crm_audit_events SET completed_ms=?,actor_id=?,actor_name=?,actor_role=?,resource_id=?,outcome=?,http_status=?,duration_ms=?,details=? WHERE id=?`,
        [
          Date.now(),
          u?.id || null,
          String(u?.full_name || u?.name || 'Unauthenticated / system').slice(0, 160),
          String(u?.role_id || u?.role || '').slice(0, 100),
          t.id,
          outcome,
          res.statusCode,
          Date.now() - started,
          JSON.stringify(details),
          eventId,
        ]
      );
    } catch (e) {
      console.error('Audit completion unavailable:', e.code || 'AUDIT_WRITE_FAILED');
    }
  };
  res.once('finish', () => complete(false));
  res.once('close', () => {
    if (!res.writableFinished) complete(true);
  });
  next();
}
async function recordSystem(db, { module, action, outcome = 'Success', details = {} }) {
  try {
    await ensure(db);
    const now = Date.now();
    await db.query(
      `INSERT INTO crm_audit_events(request_id,occurred_ms,completed_ms,actor_name,module,action,method,route,outcome,details) VALUES(?,?,?,'System worker',?,?, 'JOB','Background worker',?,?)`,
      [
        randomUUID(),
        now,
        now,
        module,
        action,
        outcome,
        JSON.stringify({
          submitted: clean(details),
          capture: 'Background worker event; SMTP acceptance does not confirm inbox delivery.',
        }),
      ]
    );
  } catch (e) {
    console.error('System audit unavailable:', e.code || 'AUDIT_WRITE_FAILED');
  }
}
module.exports = { ensure, clean, diff, target, selected, middleware, recordSystem };
