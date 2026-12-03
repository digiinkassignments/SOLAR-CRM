const { randomUUID } = require('node:crypto');
const ready = new WeakMap();
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const COLORS = ['#2563EB', '#7C3AED', '#0891B2', '#059669', '#DB2777', '#C2410C'];
const date = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value || '') &&
  !Number.isNaN(Date.parse(value + 'T00:00:00Z')) &&
  new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const validTime = (value) =>
  typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value);
const instant = (day, time) =>
  Date.parse(`${day}T${(validTime(time) ? time : '10:00:00').padEnd(8, ':00')}+05:30`);
async function ensure(db) {
  if (!ready.has(db))
    ready.set(
      db,
      (async () => {
        await db.query(`CREATE TABLE IF NOT EXISTS crm_calendar_events (
   id CHAR(36) PRIMARY KEY,title VARCHAR(180) NOT NULL,start_ms BIGINT NOT NULL,end_ms BIGINT NOT NULL,
   organizer_id INT NOT NULL,description TEXT NULL,location VARCHAR(600) NULL,color VARCHAR(12) NOT NULL,
   reminder_minutes INT NULL,status VARCHAR(20) NOT NULL DEFAULT 'scheduled',version INT NOT NULL DEFAULT 1,
   created_by INT NOT NULL,updated_by INT NOT NULL,created_ms BIGINT NOT NULL,updated_ms BIGINT NOT NULL,
   INDEX calendar_period(start_ms,end_ms),INDEX calendar_organizer(organizer_id,start_ms)
  ) ENGINE=InnoDB`);
        await db.query(`CREATE TABLE IF NOT EXISTS crm_calendar_guests (
   event_id CHAR(36) NOT NULL,guest_key VARCHAR(210) NOT NULL,kind VARCHAR(20) NOT NULL,ref_id INT NULL,
   user_id INT NULL,name VARCHAR(180) NOT NULL,email VARCHAR(180) NULL,
   PRIMARY KEY(event_id,guest_key),INDEX calendar_guest_user(user_id,event_id)
  ) ENGINE=InnoDB`);
        await db.query(`CREATE TABLE IF NOT EXISTS crm_calendar_jobs (
   id CHAR(36) PRIMARY KEY,event_id CHAR(36) NOT NULL,event_version INT NOT NULL,recipient_key VARCHAR(210) NOT NULL,
   channel VARCHAR(10) NOT NULL,kind VARCHAR(20) NOT NULL,user_id INT NULL,email VARCHAR(180) NULL,
   payload LONGTEXT NOT NULL,state VARCHAR(20) NOT NULL DEFAULT 'queued',attempts INT NOT NULL DEFAULT 0,
   available_ms BIGINT NOT NULL,locked_ms BIGINT NULL,last_error VARCHAR(100) NULL,sent_ms BIGINT NULL,
   UNIQUE KEY calendar_job_unique(event_id,event_version,recipient_key,channel,kind),INDEX calendar_jobs_due(state,available_ms)
  ) ENGINE=InnoDB`);
        // Completion is stored on the original follow-up record, never on a calendar copy.
        const [columns] = await db.query('SHOW COLUMNS FROM lead_followups');
        for (const [name, type] of [
          ['calendar_status', "VARCHAR(20) NOT NULL DEFAULT 'Pending'"],
          ['calendar_completed_ms', 'BIGINT NULL'],
          ['calendar_completed_by', 'INT NULL'],
        ]) {
          if (!columns.some((c) => c.Field === name))
            try {
              await db.query(`ALTER TABLE lead_followups ADD COLUMN ${name} ${type}`);
            } catch (e) {
              if (e.code !== 'ER_DUP_FIELDNAME') throw e;
            }
        }
      })().catch((e) => {
        ready.delete(db);
        throw e;
      })
    );
  return ready.get(db);
}
async function identity(db, user) {
  const [[row]] = await db.query(
    "SELECT u.id,u.role_id,u.full_name,u.email,r.role_name,r.permissions FROM users u LEFT JOIN roles r ON r.id=u.role_id WHERE u.id=? AND u.status='Active' AND u.is_deleted=0",
    [user.id]
  );
  if (!row) fail('Active user account required.', 403);
  return row;
}
async function target(db, actor, id) {
  const selected = Number(id || actor.id);
  if (!Number.isSafeInteger(selected) || selected <= 0) fail('Choose a valid employee.');
  if (selected !== Number(actor.id) && Number(actor.role_id) !== 1)
    fail('You can only view your own calendar.', 403);
  const [[row]] = await db.query(
    "SELECT id,full_name FROM users WHERE id=? AND status='Active' AND is_deleted=0",
    [selected]
  );
  if (!row) fail('Employee not found.', 404);
  return selected;
}
function entityScope(actor, alias, kind) {
  if (Number(actor.role_id) === 1 || (kind === 'customer' && actor.role_name === 'Finance'))
    return ['1=1', []];
  if (
    [4].includes(Number(actor.role_id)) ||
    ['Finance', 'Application Manager'].includes(actor.role_name)
  )
    return ['1=0', []];
  if (Number(actor.role_id) === 2) {
    if (kind === 'customer')
      return [
        `(${alias}.assigned_to=? OR EXISTS (SELECT 1 FROM leads cl WHERE cl.id=${alias}.lead_id AND cl.is_deleted=0 AND cl.assigned_to IN (SELECT id FROM users WHERE manager_id=? AND role_id=3 AND is_deleted=0)) OR (${alias}.lead_id IS NULL AND ${alias}.assigned_to IN (SELECT id FROM users WHERE manager_id=? AND role_id=3 AND is_deleted=0)))`,
        [actor.id, actor.id, actor.id],
      ];
    return [
      `${alias}.assigned_to IN (SELECT id FROM users WHERE manager_id=? AND role_id=3 AND is_deleted=0)`,
      [actor.id],
    ];
  }
  if (kind === 'customer' && Number(actor.role_id) === 3)
    return [`(${alias}.assigned_to=? OR ${alias}.created_by=?)`, [actor.id, actor.id]];

  return [`${alias}.assigned_to=?`, [actor.id]];
}
const email = (value) =>
  typeof value === 'string' &&
  value.length <= 180 &&
  /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value);
async function guests(db, actor, input) {
  if (!Array.isArray(input) || input.length > 30) fail('A meeting supports up to 30 added guests.');
  const result = [];
  for (const item of input) {
    if (item.kind === 'email') {
      if (!email(item.email)) fail('Enter a valid external email.');
      result.push({
        kind: 'email',
        key: 'email:' + item.email.toLowerCase(),
        email: item.email.toLowerCase(),
        name: item.email,
        ref_id: null,
        user_id: null,
      });
      continue;
    }
    if (
      !['employee', 'lead', 'customer'].includes(item.kind) ||
      !Number.isSafeInteger(Number(item.id))
    )
      fail('Choose a valid guest.');
    let row;
    if (item.kind === 'employee') {
      [[row]] = await db.query(
        "SELECT id,full_name AS name,email FROM users WHERE id=? AND is_deleted=0 AND status='Active'",
        [item.id]
      );
    } else {
      const table = item.kind === 'lead' ? 'leads' : 'customers',
        [scope, params] = entityScope(actor, 'a', item.kind);
      [[row]] = await db.query(
        `SELECT id,customer_name AS name,email FROM ${table} a WHERE a.id=? AND a.is_deleted=0 AND ${scope}`,
        [item.id, ...params]
      );
      if (row && !email(row.email))
        fail('This lead/customer has no valid saved email. Update the original record first.');
    }
    if (!row) fail('Guest is unavailable or outside your access.', 403);
    result.push({
      kind: item.kind,
      key: item.kind + ':' + row.id,
      ref_id: row.id,
      user_id: item.kind === 'employee' ? row.id : null,
      name: row.name,
      email: email(row.email) ? row.email.toLowerCase() : null,
    });
  }
  // Prefer internal guests so an employee also selected by email is still a participant.
  result.sort((a, b) => Number(Boolean(b.user_id)) - Number(Boolean(a.user_id)));
  const keys = new Set(),
    emails = new Set();
  return result.filter((g) => {
    if (keys.has(g.key) || (g.email && emails.has(g.email))) return false;
    keys.add(g.key);
    if (g.email) emails.add(g.email);
    return true;
  });
}
function validate(input) {
  const title = String(input.title || '').trim(),
    description = String(input.description || ''),
    location = String(input.location || '');
  const start = Date.parse(input.start),
    end = Date.parse(input.end);
  if (!title || title.length > 180) fail('Title is required (maximum 180 characters).');
  if (
    !/([zZ]|[+-]\d\d:\d\d)$/.test(input.start || '') ||
    !/([zZ]|[+-]\d\d:\d\d)$/.test(input.end || '') ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start
  )
    fail('Use valid start/end times with timezone; end must be later than start.');
  if (description.length > 5000 || location.length > 600)
    fail('Description or location is too long.');
  if (input.reminder_minutes !== null && ![5, 15, 30, 60].includes(Number(input.reminder_minutes)))
    fail('Choose a supported reminder.');
  if (!COLORS.includes(input.color)) fail('Choose a supported event colour.');
  return {
    title,
    description,
    location,
    start_ms: start,
    end_ms: end,
    color: input.color,
    reminder_minutes: input.reminder_minutes === null ? null : Number(input.reminder_minutes),
  };
}
async function event(db, id, actor, lock = false) {
  const [[row]] = await db.query(
    `SELECT e.*,u.full_name AS organizer_name,c.full_name AS created_by_name,v.full_name AS updated_by_name FROM crm_calendar_events e LEFT JOIN users u ON u.id=e.organizer_id LEFT JOIN users c ON c.id=e.created_by LEFT JOIN users v ON v.id=e.updated_by WHERE e.id=?${lock ? ' FOR UPDATE' : ''}`,
    [id]
  );
  if (!row) fail('Meeting not found.', 404);
  const [people] = await db.query('SELECT * FROM crm_calendar_guests WHERE event_id=?', [id]);
  if (
    Number(actor.role_id) !== 1 &&
    Number(row.organizer_id) !== Number(actor.id) &&
    !people.some((g) => Number(g.user_id) === Number(actor.id))
  )
    fail('Meeting not found.', 404);
  row.guests = people;
  row.can_edit = Number(actor.role_id) === 1 || Number(row.organizer_id) === Number(actor.id);
  return row;
}
function present(row) {
  return {
    ...row,
    start: new Date(Number(row.start_ms)).toISOString(),
    end: new Date(Number(row.end_ms)).toISOString(),
    kind: 'meeting',
    id: row.id,
  };
}
async function queue(db, row, people, kind, origin, available = Date.now()) {
  const snapshot = {
    title: row.title,
    start_ms: row.start_ms,
    end_ms: row.end_ms,
    location: row.location,
    description: row.description,
    origin,
    id: row.id,
    organizer_id: row.organizer_id,
  };
  for (const guest of people) {
    const channels = [...(guest.user_id ? ['bell'] : []), ...(guest.email ? ['email'] : [])];
    for (const channel of channels)
      await db.query(
        `INSERT IGNORE INTO crm_calendar_jobs(id,event_id,event_version,recipient_key,channel,kind,user_id,email,payload,available_ms) VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          randomUUID(),
          row.id,
          row.version,
          guest.guest_key || guest.key,
          channel,
          kind,
          guest.user_id || null,
          guest.email || null,
          JSON.stringify(snapshot),
          available,
        ]
      );
  }
}
async function save(db, actor, input, id, origin) {
  await ensure(db);
  const data = validate(input);
  const requested = await guests(db, actor, input.guests || []);
  const selected = await target(db, actor, input.employee_id);
  const organizer = {
    kind: 'employee',
    key: 'employee:' + actor.id,
    ref_id: actor.id,
    user_id: actor.id,
    name: actor.full_name,
    email: email(actor.email) ? actor.email.toLowerCase() : null,
  };
  let people = requested;
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    let previous = null;
    if (id) {
      previous = await event(c, id, actor, true);
      if (!previous.can_edit) fail('Only the organizer or Admin may edit this meeting.', 403);
      if (previous.status !== 'scheduled') fail('Cancelled meetings cannot be edited.', 409);
      if (Number(input.version) !== Number(previous.version))
        fail('Meeting changed. Refresh and reopen it before saving.', 409);
    }
    const owner = previous
      ? {
          kind: 'employee',
          key: 'employee:' + previous.organizer_id,
          ref_id: previous.organizer_id,
          user_id: previous.organizer_id,
          name: previous.organizer_name,
          email: null,
        }
      : organizer;
    if (previous) {
      const [[user]] = await c.query('SELECT email FROM users WHERE id=?', [owner.user_id]);
      owner.email = email(user?.email) ? user.email.toLowerCase() : null;
    }
    if (
      !previous &&
      selected !== Number(actor.id) &&
      !people.some((g) => Number(g.user_id) === selected)
    ) {
      const [added] = await c.query(
        "SELECT id,full_name,email FROM users WHERE id=? AND status='Active' AND is_deleted=0",
        [selected]
      );
      people.push({
        kind: 'employee',
        key: 'employee:' + selected,
        ref_id: selected,
        user_id: selected,
        name: added[0].full_name,
        email: email(added[0].email) ? added[0].email.toLowerCase() : null,
      });
    }
    people = [
      owner,
      ...people.filter(
        (g) =>
          Number(g.user_id) !== Number(owner.user_id) && (!owner.email || g.email !== owner.email)
      ),
    ];
    if (people.length > 31) fail('A meeting supports up to 30 added guests.');
    const internal = [
      ...new Set(people.filter((g) => g.user_id).map((g) => Number(g.user_id))),
    ].sort((a, b) => a - b);
    await c.query(
      `SELECT id FROM users WHERE id IN (${internal.map(() => '?').join(',')}) ORDER BY id FOR UPDATE`,
      internal
    );
    const [conflicts] = await c.query(
      `SELECT e.id FROM crm_calendar_events e JOIN crm_calendar_guests g ON g.event_id=e.id WHERE e.status='scheduled' AND e.start_ms<? AND e.end_ms>? AND e.id<>? AND g.user_id IN (${internal.map(() => '?').join(',')}) LIMIT 1 FOR UPDATE`,
      [data.end_ms, data.start_ms, id || '', ...internal]
    );
    if (conflicts.length)
      fail('An internal participant already has a meeting at this time. Choose another slot.', 409);
    const now = Date.now(),
      row = {
        ...data,
        id: id || randomUUID(),
        organizer_id: owner.user_id,
        version: previous ? Number(previous.version) + 1 : 1,
        status: 'scheduled',
      };
    if (previous) {
      await c.query(
        'UPDATE crm_calendar_events SET title=?,start_ms=?,end_ms=?,description=?,location=?,color=?,reminder_minutes=?,version=?,updated_by=?,updated_ms=? WHERE id=?',
        [
          row.title,
          row.start_ms,
          row.end_ms,
          row.description,
          row.location,
          row.color,
          row.reminder_minutes,
          row.version,
          actor.id,
          now,
          row.id,
        ]
      );
      await c.query('DELETE FROM crm_calendar_guests WHERE event_id=?', [id]);
      await c.query(
        "UPDATE crm_calendar_jobs SET state='superseded' WHERE event_id=? AND state IN ('queued','failed')",
        [id]
      );
    } else
      await c.query(
        'INSERT INTO crm_calendar_events(id,title,start_ms,end_ms,organizer_id,description,location,color,reminder_minutes,version,created_by,updated_by,created_ms,updated_ms) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
          row.id,
          row.title,
          row.start_ms,
          row.end_ms,
          row.organizer_id,
          row.description,
          row.location,
          row.color,
          row.reminder_minutes,
          row.version,
          actor.id,
          actor.id,
          now,
          now,
        ]
      );
    for (const g of people)
      await c.query(
        'INSERT INTO crm_calendar_guests(event_id,guest_key,kind,ref_id,user_id,name,email) VALUES (?,?,?,?,?,?,?)',
        [row.id, g.key, g.kind, g.ref_id, g.user_id, g.name, g.email]
      );
    const oldKeys = new Set(previous?.guests.map((g) => g.guest_key) || []),
      newKeys = new Set(people.map((g) => g.key));
    await queue(
      c,
      row,
      people.filter((g) => !oldKeys.has(g.key)),
      'invitation',
      origin
    );
    if (previous) {
      await queue(
        c,
        row,
        people.filter((g) => oldKeys.has(g.key)),
        'updated',
        origin
      );
      await queue(
        c,
        { ...previous, version: row.version },
        previous.guests.filter((g) => !newKeys.has(g.guest_key)),
        'removed',
        origin
      );
    }
    if (row.reminder_minutes !== null && row.start_ms - row.reminder_minutes * 60000 > now)
      await queue(c, row, people, 'reminder', origin, row.start_ms - row.reminder_minutes * 60000);
    await c.commit();
    return row.id;
  } catch (e) {
    await c.rollback();
    if (e.code === 'ER_LOCK_DEADLOCK')
      fail('Another booking changed this slot. Refresh and try again.', 409);
    throw e;
  } finally {
    c.release();
  }
}
async function cancel(db, actor, id, version, origin) {
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const row = await event(c, id, actor, true);
    if (!row.can_edit) fail('Only the organizer or Admin may cancel.', 403);
    if (Number(version) !== Number(row.version) || row.status !== 'scheduled')
      fail('Meeting changed. Refresh before cancelling.', 409);
    row.version++;
    await c.query(
      "UPDATE crm_calendar_events SET status='cancelled',version=?,updated_by=?,updated_ms=? WHERE id=?",
      [row.version, actor.id, Date.now(), id]
    );
    await c.query(
      "UPDATE crm_calendar_jobs SET state='superseded' WHERE event_id=? AND state IN ('queued','failed')",
      [id]
    );
    await queue(c, row, row.guests, 'cancelled', origin);
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
module.exports = {
  ensure,
  identity,
  target,
  entityScope,
  guests,
  validate,
  event,
  present,
  queue,
  save,
  cancel,
  instant,
  validTime,
  date,
  fail,
  COLORS,
};
