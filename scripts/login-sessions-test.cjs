const assert = require('node:assert/strict');
const mysql = require('../solar_crm_backend/node_modules/mysql2/promise');
const express = require('../solar_crm_backend/node_modules/express');
const jwt = require('../solar_crm_backend/node_modules/jsonwebtoken');
const bcrypt = require('../solar_crm_backend/node_modules/bcrypt');
process.env.JWT_SECRET = 'local-session-test-only';
process.env.JWT_EXPIRES_IN = '1h';
const sessions = require('../solar_crm_backend/services/loginSessions');
const { login } = require('../solar_crm_backend/controllers/authController');
const { verifyToken } = require('../solar_crm_backend/middleware/authMiddleware');
async function main() {
  const db = await mysql.createConnection({
    host: '127.0.0.1',
    port: Number(process.env.SESSION_TEST_DB_PORT || 3317),
    user: 'root',
    multipleStatements: false,
  });
  const database = 'sessions_qa_' + Date.now();
  let server;
  try {
    await db.query('CREATE DATABASE ' + database);
    await db.query('USE ' + database);
    await db.query(
      'CREATE TABLE roles(id INT PRIMARY KEY,role_name VARCHAR(60),permissions TEXT,is_system TINYINT)'
    );
    await db.query(
      "INSERT INTO roles VALUES (1,'Super Admin','[]',1),(3,'Sales Executive','[]',1),(7,'Application Manager','[]',1)"
    );
    await db.query(
      'CREATE TABLE users(id INT PRIMARY KEY,role_id INT,manager_id INT NULL,full_name VARCHAR(80),username VARCHAR(80),email VARCHAR(80),phone VARCHAR(30),password VARCHAR(100),profile_image VARCHAR(255),status VARCHAR(20),last_login DATETIME,is_password_changed TINYINT,is_deleted TINYINT DEFAULT 0)'
    );
    for (const [id, role] of [
      [1, 1],
      [2, 3],
      [3, 7],
    ])
      await db.query(
        "INSERT INTO users(id,role_id,full_name,username,email,phone,password,status,is_password_changed) VALUES (?,?,?,?,?,?,?,'Active',1)",
        [
          id,
          role,
          'QA ' + id,
          'qa' + id,
          'qa' + id + '@example.com',
          '987654321' + id,
          await bcrypt.hash('qa-password', 4),
        ]
      );
    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      req.db = db;
      req.clientInfo = { id: 42, status: 'Active' };
      next();
    });
    app.post('/api/auth/login', login);
    app.use(require('../solar_crm_backend/middleware/sessionGuard'));
    app.use('/api/auth/sessions', require('../solar_crm_backend/routes/sessionRoutes'));
    app.get('/api/protected', verifyToken, (req, res) => res.json({ success: true }));
    server = await new Promise((r) => {
      const s = app.listen(0, '127.0.0.1', () => r(s));
    });
    const root = `http://127.0.0.1:${server.address().port}`;
    const call = async (path, token, body) => {
      const response = await fetch(root + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130.0.0.0',
          'X-Forwarded-For': '8.8.8.8',
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return { status: response.status, ...(await response.json()) };
    };
    const sign = async (id, location) => {
      const r = await call('/api/auth/login', null, {
        login: 'qa' + id,
        password: 'qa-password',
        location,
      });
      assert.equal(r.status, 200);
      return r.token;
    };
    const admin = await sign(1, {
      status: 'recorded',
      latitude: 26.9124,
      longitude: 75.7873,
      accuracy: 109,
    });
    const employee = await sign(2, { status: 'denied' });
    const second = await sign(2, { status: 'timeout' });
    const appManager = await sign(3, { status: 'unavailable' });
    assert.notEqual(
      employee,
      second,
      'Each sign-in has a unique token/session, even within the same second'
    );
    const list = await call('/api/auth/sessions?scope=employees', admin);
    assert.equal(list.total, 4);
    assert.equal(list.data.find((s) => s.user_id === 1).location.latitude, 26.9124);
    assert.equal(
      list.data.find((s) => s.user_id === 1).ip,
      '127.0.0.1',
      'Untrusted forwarded IP is ignored'
    );
    const own = await call('/api/auth/sessions', employee);
    assert.equal(own.total, 2);
    assert(own.data.every((s) => s.user_id === 2));
    assert(own.data.every((s) => s.location.latitude === null));
    assert.equal((await call('/api/auth/sessions?scope=employees', employee)).status, 403);
    assert.equal(
      (await call('/api/auth/sessions', appManager)).total,
      1,
      'Portal roles have their own sessions'
    );
    const adminSession = list.data.find((s) => s.user_id === 1);
    assert.equal(
      (await call(`/api/auth/sessions/${adminSession.id}/revoke`, employee, {})).status,
      404,
      'Cannot revoke someone else'
    );
    const employeeId = jwt.decode(employee).sid;
    assert.equal((await call(`/api/auth/sessions/${employeeId}/revoke`, admin, {})).status, 200);
    assert.equal(
      (await call('/api/protected', employee)).status,
      401,
      'Revoked JWT fails protected endpoints'
    );
    assert.equal((await call('/api/protected', second)).status, 200);
    await db.query('UPDATE login_sessions SET last_active_ms=? WHERE id=?', [
      Date.now() - 120000,
      jwt.decode(second).sid,
    ]);
    await call('/api/protected', second);
    const [[active]] = await db.query('SELECT last_active_ms FROM login_sessions WHERE id=?', [
      jwt.decode(second).sid,
    ]);
    assert(Date.now() - Number(active.last_active_ms) < 5000);
    const old = jwt.sign({ id: 2, role_id: 3, client_id: 42 }, process.env.JWT_SECRET, {
      expiresIn: '1h',
    });
    assert.equal((await call('/api/protected', old)).status, 200);
    const legacy = (await call('/api/auth/sessions', old)).data.find((s) => s.legacy);
    assert.equal(legacy.location.status, 'legacy');
    assert.equal(legacy.ip, null);
    assert.equal((await call('/api/auth/sessions/revoke-all', second, {})).status, 200);
    assert.equal((await call('/api/protected', second)).status, 401);
    assert.equal((await call('/api/protected', old)).status, 401);
    assert.equal((await call('/api/protected', admin)).status, 200);
    const unseen = jwt.sign(
      { id: 2, role_id: 3, client_id: 42, iat: Math.floor(Date.now() / 1000) - 30 },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    assert.equal(
      (await call('/api/protected', unseen)).status,
      401,
      'Revoke all also rejects previously unseen legacy tokens'
    );
    const fresh = await sign(2, { status: 'recorded', latitude: 999, longitude: 0, accuracy: 5 });
    assert.equal((await call('/api/auth/sessions/current', fresh)).data.location.latitude, null);
    assert.equal((await call('/api/auth/sessions/logout', fresh, {})).status, 200);
    assert.equal((await call('/api/protected', fresh)).status, 401);
    const expired = await sign(2, { status: 'unsupported' });
    await db.query('UPDATE login_sessions SET expires_ms=? WHERE id=?', [
      Date.now() - 1,
      jwt.decode(expired).sid,
    ]);
    assert.equal((await call('/api/protected', expired)).status, 401);
    const mismatch = jwt.sign({ id: 2, role_id: 3, client_id: 99 }, process.env.JWT_SECRET, {
      expiresIn: '1h',
    });
    assert.equal((await call('/api/protected', mismatch)).status, 403);
    const deactivated = await sign(2, { status: 'not_requested' });
    await db.query("UPDATE users SET status='Inactive' WHERE id=2");
    assert.equal((await call('/api/protected', deactivated)).status, 401);
    const result = sessions.present(
      {
        id: 'time',
        signed_in_ms: Date.UTC(2026, 11, 3, 12, 57),
        last_active_ms: Date.UTC(2026, 11, 3, 12, 57),
        location_ms: Date.UTC(2026, 11, 3, 12, 57),
        latitude: 0,
        longitude: 0,
        location_reason: 'recorded',
      },
      'time'
    );
    assert.equal(
      result.signed_in_at,
      result.location.captured_at,
      'Both timestamps use the same UTC encoding'
    );
    assert.equal(result.location.latitude, 0, 'Zero coordinates are valid');
    console.log(
      'PASS: real MySQL login/session lifecycle, optional location, tenant boundaries, employee isolation, portal access, revocation, logout, expiry, legacy tokens, timestamps and active-account enforcement.'
    );
  } finally {
    if (server) await new Promise((r) => server.close(r));
    await db.query('DROP DATABASE ' + database);
    await db.end();
    await require('../solar_crm_backend/config/db').db.end();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
