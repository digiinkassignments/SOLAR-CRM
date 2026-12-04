const { randomBytes, createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
const ready = new WeakMap();
const hash = (s) => createHash('sha256').update(s).digest('hex');
const cookie = (req, name) => {
  try {
    return decodeURIComponent(
      String(req.headers.cookie || '')
        .split(';')
        .map((x) => x.trim())
        .find((x) => x.startsWith(name + '='))
        ?.slice(name.length + 1) || ''
    );
  } catch {
    return '';
  }
};
function setCookie(req, res, name, value, age, path = '/api/auth') {
  res.append(
    'Set-Cookie',
    `${name}=${encodeURIComponent(value)}; Path=${path}; HttpOnly; SameSite=Strict; Max-Age=${age}${req.secure || process.env.NODE_ENV === 'production' ? '; Secure' : ''}`
  );
}
async function ensure(db) {
  if (!ready.has(db))
    ready.set(
      db,
      (async () => {
        await require('./loginSessions').ensure(db);
        const [passwordColumns] = await db.query("SHOW COLUMNS FROM users LIKE 'password'");
        const passwordColumn = passwordColumns[0];
        if (
          passwordColumn &&
          /^(var)?char\((\d+)\)$/i.test(passwordColumn.Type) &&
          Number(passwordColumn.Type.match(/\d+/)[0]) < 255
        )
          await db.query(
            `ALTER TABLE users MODIFY COLUMN password VARCHAR(255) ${passwordColumn.Null === 'YES' ? 'NULL' : 'NOT NULL'}`
          );
        const [cols] = await db.query('SHOW COLUMNS FROM login_sessions');
        for (const [n, t] of [
          ['refresh_hash', 'CHAR(64) NULL'],
          ['previous_refresh_hash', 'CHAR(64) NULL'],
          ['refresh_rotated_ms', 'BIGINT NULL'],
          ['locality', 'VARCHAR(300) NULL'],
          ['branch_id', 'INT NULL'],
          ['branch_label', 'VARCHAR(180) NULL'],
        ])
          if (!cols.some((c) => c.Field === n))
            try {
              await db.query(`ALTER TABLE login_sessions ADD COLUMN ${n} ${t}`);
            } catch (e) {
              if (e.code !== 'ER_DUP_FIELDNAME') throw e;
            }
        await db.query(
          `CREATE TABLE IF NOT EXISTS login_recognized_browsers(user_id INT NOT NULL,device_hash CHAR(64) NOT NULL,created_ms BIGINT NOT NULL,last_seen_ms BIGINT NOT NULL,expires_ms BIGINT NOT NULL,PRIMARY KEY(user_id,device_hash)) ENGINE=InnoDB`
        );
        await db.query(
          `CREATE TABLE IF NOT EXISTS login_security_mail(id CHAR(36) PRIMARY KEY,session_id CHAR(36) NOT NULL UNIQUE,user_id INT NOT NULL,email VARCHAR(180) NOT NULL,payload LONGTEXT NOT NULL,state VARCHAR(20) NOT NULL DEFAULT 'queued',attempts INT NOT NULL DEFAULT 0,available_ms BIGINT NOT NULL,locked_ms BIGINT NULL,last_error VARCHAR(100) NULL,sent_ms BIGINT NULL,INDEX security_mail_due(state,available_ms)) ENGINE=InnoDB`
        );
        await db.query(
          `CREATE TABLE IF NOT EXISTS login_rate_limits(bucket CHAR(64) PRIMARY KEY,attempts INT NOT NULL,reset_ms BIGINT NOT NULL) ENGINE=InnoDB`
        );
      })().catch((e) => {
        ready.delete(db);
        throw e;
      })
    );
  return ready.get(db);
}
async function limit(req, res, next) {
  try {
    await ensure(req.db);
    const now = Date.now();
    const keys = [
      hash('ip:' + req.ip),
      hash(
        'account:' +
          String(req.body?.login || '')
            .trim()
            .toLowerCase()
      ),
    ];
    for (const [i, key] of keys.entries()) {
      await req.db.query(
        'INSERT INTO login_rate_limits(bucket,attempts,reset_ms) VALUES (?,1,?) ON DUPLICATE KEY UPDATE attempts=IF(reset_ms<?,1,attempts+1),reset_ms=IF(reset_ms<?,VALUES(reset_ms),reset_ms)',
        [key, now + 900000, now, now]
      );
      const [[r]] = await req.db.query(
        'SELECT attempts,reset_ms FROM login_rate_limits WHERE bucket=?',
        [key]
      );
      if (r.attempts > (i === 0 ? 80 : 20)) {
        res.set('Retry-After', String(Math.max(1, Math.ceil((r.reset_ms - now) / 1000))));
        return res
          .status(429)
          .json({ success: false, message: 'Too many sign-in attempts. Please try again later.' });
      }
    }
    next();
  } catch (e) {
    next(e);
  }
}
function originGuard(req, res, next) {
  const origin = req.get('origin');
  if (
    (origin && origin !== `${req.protocol}://${req.get('host')}`) ||
    req.get('sec-fetch-site') === 'cross-site'
  )
    return res.status(403).json({ success: false, message: 'Same-site authentication required.' });
  next();
}
function claims(user, tenant, sid) {
  let permissions = user.permissions || [];
  try {
    if (typeof permissions === 'string') permissions = JSON.parse(permissions);
  } catch {
    permissions = [];
  }
  return {
    id: user.id,
    sid,
    sv: 2,
    role_id: user.role_id,
    client_id: tenant,
    permissions,
    portal_role: require('./portalRoles').portalRole(user.role_name),
  };
}
const tokenFor = (user, tenant, sid) =>
  jwt.sign(claims(user, tenant, sid), process.env.JWT_SECRET, { expiresIn: '15m' });
async function enroll(req, res, user, sid) {
  const db = req.db;
  await ensure(db);
  const refresh = sid + '.' + randomBytes(32).toString('base64url'),
    now = Date.now();
  const [[s]] = await db.query('SELECT * FROM login_sessions WHERE id=?', [sid]);
  const loc = require('./locality')(s.latitude, s.longitude);
  const branch = await branchAccess(db, user.id);
  await db.query(
    'UPDATE login_sessions SET refresh_hash=?,expires_ms=?,locality=?,branch_id=?,branch_label=? WHERE id=?',
    [
      hash(refresh),
      now + 7 * 86400000,
      loc?.label || null,
      branch?.id || null,
      branch?.label || null,
      sid,
    ]
  );
  setCookie(req, res, 'crm_refresh', refresh, 7 * 86400, '/api/auth/refresh');
  let recognized;
  try {
    recognized = jwt.verify(cookie(req, 'crm_browser'), process.env.JWT_SECRET, {
      audience: 'recognized-browser',
    }).device;
  } catch {}
  const device =
    typeof recognized === 'string' && /^[A-Za-z0-9_-]{43}$/.test(recognized)
      ? recognized
      : randomBytes(32).toString('base64url');
  const c = db.getConnection ? await db.getConnection() : db;
  try {
    await c.beginTransaction();
    const [[old]] = await c.query(
      'SELECT expires_ms FROM login_recognized_browsers WHERE user_id=? AND device_hash=? FOR UPDATE',
      [user.id, hash(device)]
    );
    await c.query(
      'INSERT INTO login_recognized_browsers(user_id,device_hash,created_ms,last_seen_ms,expires_ms) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE last_seen_ms=VALUES(last_seen_ms),expires_ms=VALUES(expires_ms)',
      [user.id, hash(device), now, now, now + 180 * 86400000]
    );
    if (
      (!old || Number(old.expires_ms) <= now) &&
      /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(user.email || '')
    ) {
      const payload = {
        ...require('./loginSessions').present({ ...s, locality: loc?.label }, sid),
        name: user.full_name,
        origin: `${req.protocol}://${req.get('host')}`,
      };
      await c.query(
        'INSERT IGNORE INTO login_security_mail(id,session_id,user_id,email,payload,available_ms) VALUES (UUID(),?,?,?,?,?)',
        [sid, user.id, user.email, JSON.stringify(payload), now]
      );
    }
    await c.commit();
  } catch (e) {
    await c.rollback();
    console.error('New-browser alert deferred:', e.code || e.name);
  } finally {
    if (c !== db) c.release();
  }
  setCookie(
    req,
    res,
    'crm_browser',
    jwt.sign({ device }, process.env.JWT_SECRET, {
      audience: 'recognized-browser',
      expiresIn: '180d',
    }),
    180 * 86400
  );
}
async function refresh(req, res) {
  if (['Deleted', 'Suspended', 'Inactive'].includes(req.clientInfo?.status))
    return res.status(401).json({ code: 'SESSION_ENDED' });
  await ensure(req.db);
  const raw = cookie(req, 'crm_refresh'),
    id = raw.split('.')[0];
  if (!/^[a-f0-9-]{36}$/.test(id || ''))
    return res.status(401).json({ code: 'SESSION_ENDED', message: 'Please sign in again.' });
  const c = req.db.getConnection ? await req.db.getConnection() : req.db;
  try {
    await c.beginTransaction();
    const [[s]] = await c.query('SELECT * FROM login_sessions WHERE id=? FOR UPDATE', [id]);
    const tenant = String(req.clientInfo?.id || 'local');
    if (!s || s.tenant_key !== tenant || s.ended_ms || Number(s.expires_ms) <= Date.now())
      throw Error('SESSION_ENDED');
    if (hash(raw) !== s.refresh_hash) {
      if (
        hash(raw) === s.previous_refresh_hash &&
        Date.now() - Number(s.refresh_rotated_ms) < 10000
      ) {
        await c.rollback();
        return res.status(409).json({ code: 'REFRESH_RETRY' });
      }
      if (hash(raw) === s.previous_refresh_hash) {
        await c.query(
          "UPDATE login_sessions SET ended_ms=?,end_reason='refresh_reuse' WHERE id=?",
          [Date.now(), id]
        );
        await c.commit();
      }
      throw Error('SESSION_ENDED');
    }
    const [[user]] = await c.query(
      "SELECT u.*,r.role_name,r.permissions FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=? AND u.status='Active' AND u.is_deleted=0",
      [s.user_id]
    );
    if (!user) throw Error('SESSION_ENDED');
    await branchAccess(c, user.id);
    const next = id + '.' + randomBytes(32).toString('base64url');
    await c.query(
      'UPDATE login_sessions SET previous_refresh_hash=refresh_hash,refresh_hash=?,refresh_rotated_ms=?,last_active_ms=? WHERE id=?',
      [hash(next), Date.now(), Date.now(), id]
    );
    await c.commit();
    setCookie(
      req,
      res,
      'crm_refresh',
      next,
      Math.max(0, Math.floor((Number(s.expires_ms) - Date.now()) / 1000)),
      '/api/auth/refresh'
    );
    delete user.password;
    try {
      if (typeof user.permissions === 'string') user.permissions = JSON.parse(user.permissions);
    } catch {
      user.permissions = [];
    }
    res.set('Cache-Control', 'no-store');
    const publicUser=Object.fromEntries(['id','role_id','manager_id','full_name','username','email','phone','profile_image','status','last_login','is_password_changed','role_name','permissions','branch_id'].filter(k=>Object.hasOwn(user,k)).map(k=>[k,user[k]]));
    return res.json({ success: true, token: tokenFor(user, req.clientInfo?.id || null, id), user:publicUser });
  } catch (e) {
    await c.rollback();
    if (e.message !== 'SESSION_ENDED' && !e.status) {
      console.error('Session refresh unavailable:', e.code || e.name);
      return res
        .status(503)
        .json({ message: 'Session verification is temporarily unavailable. Please retry.' });
    }
    setCookie(req, res, 'crm_refresh', '', 0, '/api/auth/refresh');
    return res
      .status(401)
      .json({ code: 'SESSION_ENDED', message: 'Your session has ended. Please sign in again.' });
  } finally {
    if (c !== req.db) c.release();
  }
}
async function branchAccess(db, id) {
  const [[u]] = await db.query('SELECT * FROM users WHERE id=?', [id]);
  if (!u?.branch_id) return null;
  const [tables] = await db.query("SHOW TABLES LIKE 'branches'");
  if (!tables.length)
    throw Object.assign(Error('Configured branch is unavailable.'), { status: 403 });
  const [[b]] = await db.query('SELECT * FROM branches WHERE id=?', [u.branch_id]);
  if (!b || b.is_deleted || ['Inactive', 'Suspended', 'Deleted'].includes(b.status))
    throw Object.assign(Error('Branch access is no longer active.'), { status: 403 });
  return { id: u.branch_id, label: b.name || b.branch_name || `Branch ${u.branch_id}` };
}
module.exports = {
  branchAccess,
  ensure,
  limit,
  originGuard,
  tokenFor,
  enroll,
  refresh,
  cookie,
  setCookie,
  hash,
};
