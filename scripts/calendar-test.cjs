const assert = require('node:assert/strict');
const mysql = require('../solar_crm_backend/node_modules/mysql2/promise');
const express = require('../solar_crm_backend/node_modules/express');
const jwt = require('../solar_crm_backend/node_modules/jsonwebtoken');
const { randomUUID } = require('node:crypto');
const core = require('../solar_crm_backend/services/calendar/core');
const worker = require('../solar_crm_backend/services/calendar/worker');
const sessions = require('../solar_crm_backend/services/loginSessions');
process.env.JWT_SECRET = 'calendar-local-tests-only';
(async () => {
  const adminDb = await mysql.createConnection({ host: '127.0.0.1', port: 3317, user: 'root' });
  const database = 'calendar_qa_' + Date.now();
  let db, server;
  try {
    await adminDb.query('CREATE DATABASE ' + database);
    db = mysql.createPool({
      host: '127.0.0.1',
      port: 3317,
      user: 'root',
      database,
      connectionLimit: 8,
    });
    await db.query('CREATE TABLE roles(id INT PRIMARY KEY,role_name VARCHAR(60),permissions TEXT)');
    await db.query(
      "INSERT INTO roles VALUES (1,'Super Admin','[]'),(2,'Manager','[]'),(3,'Sales Executive','[]'),(4,'Site Engineer','[]'),(7,'Application Manager','[]')"
    );
    await db.query(
      'CREATE TABLE users(id INT PRIMARY KEY,role_id INT,full_name VARCHAR(100),email VARCHAR(180),manager_id INT NULL,status VARCHAR(20),is_deleted TINYINT DEFAULT 0)'
    );
    for (const [id, role, manager] of [
      [1, 1, null],
      [2, 3, 4],
      [3, 3, null],
      [4, 2, null],
      [5, 4, null],
      [6, 7, null],
    ])
      await db.query(
        "INSERT INTO users(id,role_id,full_name,email,manager_id,status) VALUES (?,?,?,?,?,'Active')",
        [id, role, 'Calendar QA ' + id, `calendar${id}@example.test`, manager]
      );
    await db.query(
      'CREATE TABLE leads(id INT PRIMARY KEY,customer_name VARCHAR(100),email VARCHAR(180),assigned_to INT,created_by INT,is_deleted TINYINT DEFAULT 0,status VARCHAR(40),next_action VARCHAR(255),remark TEXT,next_follow_up_date DATE,next_follow_up_time TIME,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)'
    );
    await db.query(
      "INSERT INTO leads VALUES (1,'Accessible Lead','lead@example.test',2,1,0,'Contacted','Discuss proposal','Call customer','2026-12-05','15:00:00',CURRENT_TIMESTAMP),(2,'Private Lead','private@example.test',3,1,0,'New Lead','First call','','2026-12-05','11:00:00',CURRENT_TIMESTAMP)"
    );
    await db.query(
      'CREATE TABLE lead_followups(id INT AUTO_INCREMENT PRIMARY KEY,lead_id INT,note TEXT,followup_type VARCHAR(30),follow_up_date DATE,next_follow_up_time TIME,created_by INT)'
    );
    await db.query(
      "INSERT INTO lead_followups(lead_id,note,followup_type,follow_up_date,next_follow_up_time,created_by) VALUES (1,'Discuss proposal','Call','2026-12-05',NULL,2)"
    );
    await db.query(
      'CREATE TABLE customers(id INT PRIMARY KEY,customer_name VARCHAR(100),email VARCHAR(180),assigned_to INT,is_deleted TINYINT DEFAULT 0,created_by INT DEFAULT 2,lead_id INT NULL)'
    );
    await db.query(
      "INSERT INTO customers(id,customer_name,email,assigned_to,is_deleted) VALUES (1,'Client One','client@example.test',2,0)"
    );
    await db.query('CREATE TABLE projects(id INT PRIMARY KEY,is_deleted TINYINT DEFAULT 0)');
    await db.query('CREATE TABLE site_surveys(id INT PRIMARY KEY,lead_id INT)');
    await db.query('INSERT INTO projects VALUES(10,0)');
    await db.query(
      'CREATE TABLE crm_field_tasks(id INT PRIMARY KEY,resource_type VARCHAR(10),resource_id INT,assigned_to INT,title VARCHAR(100),due_date DATE,due_time TIME,status VARCHAR(30),note TEXT,next_action TEXT,created_by INT,version INT)'
    );
    await db.query(
      "INSERT INTO crm_field_tasks VALUES (10,'project',10,5,'Inspect inverter','2026-12-05','13:00:00','Open','Check serial','Inspect wiring',1,1)"
    );
    await db.query(
      'CREATE TABLE notifications(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT,title VARCHAR(255),body TEXT,type VARCHAR(50),reference_id INT NULL)'
    );
    const tokens = {};
    for (const [id, role] of [
      [1, 1],
      [2, 3],
      [3, 3],
      [4, 2],
      [5, 4],
      [6, 7],
    ]) {
      const token = jwt.sign(
        { id, role_id: role, client_id: 42, sid: randomUUID() },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );
      await sessions.create(
        { db, body: {}, get: () => 'Calendar test', ip: '127.0.0.1' },
        jwt.decode(token),
        token
      );
      tokens[id] = token;
    }
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      req.db = db;
      req.clientInfo = { id: 42 };
      next();
    });
    app.use(require('../solar_crm_backend/middleware/sessionGuard'));
    app.use('/api/calendar', require('../solar_crm_backend/routes/calendarRoutes'));
    app.use((e, req, res, next) => {
      console.error('Calendar test route error', e.code || e.message);
      res.status(500).json({ success: false, message: e.message });
    });
    server = await new Promise((r) => {
      const s = app.listen(0, '127.0.0.1', () => r(s));
    });
    const root = `http://127.0.0.1:${server.address().port}/api/calendar`;
    const call = async (path, user = 1, body, method) => {
      const r = await fetch(root + path, {
        method: method || (body ? 'POST' : 'GET'),
        headers: {
          Authorization: 'Bearer ' + tokens[user],
          'Content-Type': 'application/json',
          Origin: 'http://127.0.0.1:4181',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: r.status, ...(await r.json()) };
    };
    const body = {
      title: 'Shared proposal meeting',
      start: '2026-12-05T16:00:00+05:30',
      end: '2026-12-05T17:00:00+05:30',
      guests: [
        { kind: 'employee', id: 2 },
        { kind: 'lead', id: 1 },
        { kind: 'customer', id: 1 },
        { kind: 'email', email: 'external@example.test' },
      ],
      employee_id: 1,
      reminder_minutes: 15,
      color: '#2563EB',
      description: 'Review <proposal> & next steps',
      location: 'Office / https://example.test/meet',
    };
    assert.equal((await call('/employees', 2)).status, 403);
    assert.equal((await call('/employees', 1)).data.length, 6);
    assert.equal((await call('/guests?kind=lead&q=Private', 2)).data.length, 0);
    assert.equal((await call('/guests?kind=lead&q=Accessible', 4)).data.length, 1);
    assert.equal((await call('/guests?kind=lead&q=Accessible', 5)).data.length, 0);
    let result = await call('/events', 1, body);
    assert.equal(result.status, 201, JSON.stringify(result));
    const id = result.data.id;
    assert.equal(result.data.guests.length, 5, 'Organizer plus four guests, single event');
    const list = '/schedule?from=2026-12-01&to=2026-12-08';
    assert((await call(list, 1)).items.some((e) => e.id === id));
    assert((await call(list, 2)).items.some((e) => e.id === id));
    assert(!(await call(list, 3)).items.some((e) => e.id === id));
    assert.equal((await call(list + '&employee_id=2', 3)).status, 403);
    assert((await call(list + '&employee_id=2', 1)).items.some((e) => e.id === id));
    assert.equal((await call('/events/' + id, 3)).status, 404);
    assert.equal((await call('/events/' + id, 2)).data.can_edit, false);
    assert.equal((await call('/events/' + id, 2, { ...body, version: 1 }, 'PUT')).status, 403);
    assert.equal(
      (
        await call('/events', 3, {
          ...body,
          title: 'Overlap',
          guests: [{ kind: 'employee', id: 2 }],
          employee_id: 3,
          start: '2026-12-05T16:30:00+05:30',
          end: '2026-12-05T17:30:00+05:30',
        })
      ).status,
      409
    );
    assert.equal(
      (
        await call('/events', 2, {
          ...body,
          employee_id: 2,
          guests: [{ kind: 'lead', id: 2 }],
          start: '2026-12-06T10:00:00+05:30',
          end: '2026-12-06T11:00:00+05:30',
        })
      ).status,
      403
    );
    assert.equal(
      (
        await call('/events', 1, {
          ...body,
          guests: Array.from({ length: 31 }, (_, i) => ({
            kind: 'email',
            email: `guest${i}@example.test`,
          })),
        })
      ).status,
      400
    );
    result = await call(
      '/events/' + id,
      1,
      {
        ...body,
        version: 1,
        description: 'New confidential agenda',
        start: '2026-12-05T17:00:00+05:30',
        end: '2026-12-05T18:00:00+05:30',
        guests: [
          { kind: 'employee', id: 2 },
          { kind: 'email', email: 'new@example.test' },
        ],
      },
      'PUT'
    );
    assert.equal(result.status, 200, JSON.stringify(result));
    assert.equal(result.data.version, 2);
    assert.equal((await call('/events/' + id, 1, { ...body, version: 1 }, 'PUT')).status, 409);
    const [[removed]] = await db.query(
      "SELECT COUNT(*) AS total FROM crm_calendar_jobs WHERE event_id=? AND event_version=2 AND kind='removed'",
      [id]
    );
    assert.equal(Number(removed.total), 3, 'Removed guests have removal emails queued');
    const [[removedJob]] = await db.query(
      "SELECT payload FROM crm_calendar_jobs WHERE event_id=? AND event_version=2 AND kind='removed' LIMIT 1",
      [id]
    );
    assert.equal(
      JSON.parse(removedJob.payload).description,
      body.description,
      'Removed guests do not receive newly changed private agenda'
    );
    const sent = [];
    await worker.processTenant(db, {
      now: Date.parse('2026-12-05T16:30:00+05:30'),
      sendMail: async (mail) => {
        sent.push(mail);
        return { accepted: [mail.to], rejected: [] };
      },
    });
    assert(sent.length > 0);
    assert(sent.every((m) => m.text.includes('IST')));
    assert(sent.some((m) => m.html.includes('&lt;proposal&gt;')));
    const [[bells]] = await db.query('SELECT COUNT(*) AS total FROM notifications');
    assert(Number(bells.total) >= 2);
    const before = sent.length;
    await worker.processTenant(db, {
      now: Date.parse('2026-12-05T16:31:00+05:30'),
      sendMail: async (mail) => {
        sent.push(mail);
        return { accepted: [mail.to] };
      },
    });
    assert.equal(sent.length, before, 'Queue claims prevent duplicate accepted emails');
    await worker.processTenant(db, {
      now: Date.parse('2026-12-05T16:46:00+05:30'),
      sendMail: async (mail) => ({ accepted: [mail.to] }),
    });
    const [[reminders]] = await db.query(
      "SELECT COUNT(*) AS total FROM crm_calendar_jobs WHERE event_id=? AND event_version=2 AND kind='reminder' AND state='sent'",
      [id]
    );
    assert(Number(reminders.total) > 0);
    assert.equal((await call('/events/' + id + '/cancel', 2, { version: 2 })).status, 403);
    assert.equal((await call('/events/' + id + '/cancel', 1, { version: 2 })).status, 200);
    assert(!(await call(list, 2)).items.some((e) => e.id === id));
    assert.equal((await call('/events/' + id, 2)).data.status, 'cancelled');
    let follow = (await call(list, 2)).items.find((e) => e.kind === 'followup' && e.lead_id === 1);
    assert(follow);
    assert.equal(
      follow.created_by_name,
      'Calendar QA 2',
      'Follow-up creator comes from the saved follow-up, not lead creator'
    );
    assert.equal(follow.start, '2026-12-05T09:30:00.000Z');
    assert.equal(
      (await call('/followups/1/complete', 3, { scheduled_at: follow.scheduled_at })).status,
      404
    );
    assert.equal(
      (await call('/followups/1/complete', 2, { scheduled_at: follow.scheduled_at })).status,
      200
    );
    assert.equal(
      (await call('/followups/1/complete', 2, { scheduled_at: follow.scheduled_at })).status,
      409
    );
    const [[lead]] = await db.query('SELECT next_follow_up_date FROM leads WHERE id=1');
    assert.equal(lead.next_follow_up_date, null);
    const [[original]] = await db.query('SELECT calendar_status FROM lead_followups WHERE id=1');
    assert.equal(original.calendar_status, 'Completed');
    assert.equal(
      (await call(list, 2)).items.filter((e) => e.kind === 'followup' && e.lead_id === 1).length,
      1,
      'Completed original follow-up remains a single source item'
    );
    const taskRead = await call('/tasks/10', 5);
    assert.equal(taskRead.status, 200);
    assert.equal((await call('/tasks/10', 2)).status, 404);
    assert.equal(
      (
        await call(
          '/tasks/10/checklist',
          5,
          { version: 1, checklist: [{ label: 'Verify serial', done: true }] },
          'PUT'
        )
      ).status,
      200
    );
    const checklistTask = (await call('/tasks/10', 5)).data;
    assert.equal(checklistTask.version, 2);
    assert.equal(checklistTask.checklist[0].done, true);
    assert.equal(checklistTask.status, 'Open', 'Checklist does not bypass task evidence approval');
    assert.equal(
      (await call('/tasks/10/checklist', 5, { version: 1, checklist: [] }, 'PUT')).status,
      409
    );
    const engineer = (await call(list, 5)).items;
    assert(engineer.some((e) => e.kind === 'task' && e.source_id === 10));
    await db.query(
      "UPDATE crm_field_tasks SET status='Completed',title='Updated inspection' WHERE id=10"
    );
    assert(
      (await call(list, 5)).items.some(
        (e) => e.kind === 'task' && e.status === 'Completed' && e.title === 'Updated inspection'
      )
    );
    const simultaneous = {
      ...body,
      start: '2026-12-06T12:00:00+05:30',
      end: '2026-12-06T13:00:00+05:30',
      guests: [{ kind: 'employee', id: 2 }],
      reminder_minutes: null,
    };
    const parallel = await Promise.all([
      call('/events', 1, simultaneous),
      call('/events', 3, { ...simultaneous, employee_id: 3 }),
    ]);
    assert.deepEqual(
      parallel.map((r) => r.status).sort(),
      [201, 409],
      'Concurrent bookings cannot double-book a participant'
    );
    const event = parallel.find((r) => r.status === 201).data;
    await worker.processTenant(db, {
      sendMail: async () => {
        throw Object.assign(Error('Offline SMTP'), { code: 'ETIMEDOUT' });
      },
    });
    const [[failed]] = await db.query(
      "SELECT COUNT(*) AS total FROM crm_calendar_jobs WHERE event_id=? AND state='failed'",
      [event.id]
    );
    assert(Number(failed.total) > 0, 'SMTP failure does not undo the saved meeting');
    assert.equal(
      (await call('/events/' + event.id + '/retry', event.organizer_id === 1 ? 1 : 3, {})).status,
      200
    );
    const selectedCreate = await call('/events', 1, {
      ...body,
      title: 'Selected employee booking',
      start: '2026-12-07T09:00:00+05:30',
      end: '2026-12-07T10:00:00+05:30',
      employee_id: 2,
      guests: [],
      reminder_minutes: null,
    });
    assert.equal(selectedCreate.status, 201);
    assert(selectedCreate.data.guests.some((g) => g.user_id === 2));
    const removedSelected = await call(
      '/events/' + selectedCreate.data.id,
      1,
      {
        ...body,
        title: 'Selected employee removed',
        start: '2026-12-07T09:00:00+05:30',
        end: '2026-12-07T10:00:00+05:30',
        employee_id: 2,
        guests: [],
        reminder_minutes: null,
        version: 1,
      },
      'PUT'
    );
    assert.equal(removedSelected.status, 200);
    assert(
      !removedSelected.data.guests.some((g) => g.user_id === 2),
      'Removing the selected employee does not silently add them back'
    );
    await db.query(
      "INSERT INTO leads(id,customer_name,email,assigned_to,created_by,is_deleted,status,next_action,next_follow_up_date,next_follow_up_time) VALUES (3,'Untimed legacy follow-up','legacy@example.test',2,1,0,'Contacted','Check availability','2026-12-05',NULL)"
    );
    const untimed = (await call(list, 2)).items.find((e) => e.lead_id === 3);
    assert.equal(untimed.time_unspecified, true);
    assert.equal(
      (await call('/followups/3/complete', 2, { scheduled_at: untimed.scheduled_at })).status,
      200
    );
    const [[legacyCompletion]] = await db.query(
      'SELECT next_follow_up_time FROM lead_followups WHERE lead_id=3'
    );
    assert.equal(
      legacyCompletion.next_follow_up_time,
      null,
      'Completion does not invent a saved legacy time'
    );
    assert(
      (await call(list, 2)).items.some(
        (e) => e.lead_id === 3 && e.status === 'Completed' && e.time_unspecified
      )
    );
    await db.query('UPDATE crm_field_tasks SET assigned_to=6 WHERE id=10');
    assert(
      !(await call(list, 6)).items.some((e) => e.kind === 'task'),
      'Restricted field tasks stay inside source-role permissions'
    );
    assert.equal((await call('/tasks/10', 6)).status, 404);
    console.log(
      'PASS real MySQL: shared data, tenant-authenticated roles, guest/source access, overlap and concurrent booking locks, optimistic edits, guest removals, cancellation, follow-up completion on original rows, task sync, IST, email/bell queue, reminders, retries and deduplication. No real emails sent.'
    );
  } finally {
    if (server) await new Promise((r) => server.close(r));
    if (db) await db.end();
    await adminDb.query('DROP DATABASE ' + database);
    await adminDb.end();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
