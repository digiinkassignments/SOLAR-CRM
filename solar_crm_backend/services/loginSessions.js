const { randomUUID, createHash } = require('node:crypto');
const schemas = new WeakMap();
const schema = `CREATE TABLE IF NOT EXISTS login_sessions (
 id CHAR(36) PRIMARY KEY, user_id INT NOT NULL, tenant_key VARCHAR(80) NOT NULL,
 token_hash CHAR(64) NOT NULL UNIQUE, signed_in_ms BIGINT NOT NULL, last_active_ms BIGINT NOT NULL,
 expires_ms BIGINT NULL, ended_ms BIGINT NULL, ended_by INT NULL, end_reason VARCHAR(40) NULL,
 ip VARCHAR(80) NULL, browser VARCHAR(100) NULL, device VARCHAR(100) NULL,
 user_agent VARCHAR(512) NULL, latitude DOUBLE NULL, longitude DOUBLE NULL, accuracy DOUBLE NULL,
 location_reason VARCHAR(40) NOT NULL, location_ms BIGINT NULL, legacy TINYINT NOT NULL DEFAULT 0,
 INDEX sessions_user_time(user_id,signed_in_ms), INDEX sessions_expiry(expires_ms)
)`;
async function ensure(db) {
  if (!schemas.has(db))
    schemas.set(
      db,
      (async () => {
        await db.query(schema);
        await db.query(
          'CREATE TABLE IF NOT EXISTS login_session_revocations (user_id INT PRIMARY KEY, legacy_cutoff_ms BIGINT NOT NULL)'
        );
      })().catch((e) => {
        schemas.delete(db);
        throw e;
      })
    );
  return schemas.get(db);
}
const hash = (token) => createHash('sha256').update(token).digest('hex');
function location(input) {
  const reasons = ['denied', 'unavailable', 'timeout', 'unsupported', 'insecure', 'not_requested', 'pending', 'prompt', 'error'];
  if (
    input?.status === 'recorded' &&
    (!input.captured_at || (Number.isFinite(Number(input.captured_at)) && Math.abs(Date.now()-Number(input.captured_at))<=300000)) &&
    typeof input.latitude === 'number' &&
    Number.isFinite(input.latitude) &&
    Math.abs(input.latitude) <= 90 &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.longitude) &&
    Math.abs(input.longitude) <= 180 &&
    typeof input.accuracy === 'number' &&
    Number.isFinite(input.accuracy) &&
    input.accuracy >= 0 && input.accuracy <= 40075000
  ) {
    return {
      latitude: input.latitude,
      longitude: input.longitude,
      accuracy: input.accuracy,
      reason: 'recorded',
    };
  }
  return {
    latitude: null,
    longitude: null,
    accuracy: null,
    reason: reasons.includes(input?.status) ? input.status : 'not_requested',
  };
}
function agent(ua = '') {
  const match =
    ua.match(/(Edg|OPR|FxiOS|CriOS)\/([\d.]+)/) || ua.match(/(Firefox|Chrome|Version)\/([\d.]+)/);
  const names = { Edg: 'Edge', OPR: 'Opera', Version: 'Safari', FxiOS: 'Firefox', CriOS: 'Chrome' };
  const browser = match ? `${names[match[1]] || match[1]} ${match[2]}` : 'Unknown browser';
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Macintosh/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Unknown OS';
  return {
    browser,
    device: `${/iPad|Tablet/.test(ua) ? 'Tablet' : /Mobile|iPhone|Android/.test(ua) ? 'Mobile' : 'Desktop'} · ${os}`,
  };
}
async function create(req, claims, token, legacy = false) {
  const db = req.db;
  await ensure(db);
  const now = Date.now(),
    loc = legacy ? location(null) : location(req.body?.location);
  const ua = legacy ? '' : String(req.get('user-agent') || '').slice(0, 512),
    info = agent(ua);
  const id = claims.sid || randomUUID();
  await db.query(
    `INSERT IGNORE INTO login_sessions
 (id,user_id,tenant_key,token_hash,signed_in_ms,last_active_ms,expires_ms,ip,browser,device,user_agent,latitude,longitude,accuracy,location_reason,location_ms,legacy)
 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      claims.id,
      String(claims.client_id || 'local'),
      hash(token),
      (claims.iat || Math.floor(now / 1000)) * 1000,
      now,
      claims.exp ? claims.exp * 1000 : null,
      legacy ? null : String(req.ip || req.socket?.remoteAddress || '').replace(/^::ffff:/, ''),
      legacy ? null : info.browser,
      legacy ? null : info.device,
      ua || null,
      loc.latitude,
      loc.longitude,
      loc.accuracy,
      legacy ? 'legacy' : loc.reason,
      loc.reason === 'recorded' ? Number(req.body?.location?.captured_at || now) : null,
      legacy ? 1 : 0,
    ]
  );
  return id;
}
async function validate(req, claims, token) {
  if (claims.role === 'super_admin' || !claims.id) return;
  if (String(claims.client_id || 'local') !== String(req.clientInfo?.id || 'local'))
    throw Object.assign(Error('Workspace does not match this sign-in.'), { status: 403 });
  await ensure(req.db);
  if (!claims.sid) {
    const [cutoffs] = await req.db.query(
      'SELECT legacy_cutoff_ms FROM login_session_revocations WHERE user_id=?',
      [claims.id]
    );
    if (cutoffs[0] && (!claims.iat || claims.iat * 1000 <= Number(cutoffs[0].legacy_cutoff_ms)))
      throw Object.assign(Error('This session has ended. Please sign in again.'), {
        status: 401,
        code: 'SESSION_ENDED',
      });
  }
  let [rows] = await req.db.query(claims.sv===2 ? 'SELECT * FROM login_sessions WHERE id=? LIMIT 1' : 'SELECT * FROM login_sessions WHERE token_hash=? LIMIT 1', [claims.sv===2 ? claims.sid : hash(token)]);
  if (!rows.length && !claims.sid) {
    await create(req, claims, token, true);
    [rows] = await req.db.query('SELECT * FROM login_sessions WHERE token_hash=? LIMIT 1', [
      hash(token),
    ]);
  }
  const s = rows[0];
  if (
    !s ||
    String(s.user_id) !== String(claims.id) ||
    String(s.tenant_key) !== String(claims.client_id || 'local') ||
    (claims.sid && s.id !== claims.sid) ||
    s.ended_ms ||
    (s.expires_ms && Number(s.expires_ms) <= Date.now())
  )
    throw Object.assign(Error('This session has ended. Please sign in again.'), {
      status: 401,
      code: 'SESSION_ENDED',
    });
  const [users] = await req.db.query(
    'SELECT * FROM users WHERE id=? AND is_deleted=0 LIMIT 1',
    [claims.id]
  );
  if (!users[0] || users[0].status !== 'Active')
    throw Object.assign(Error('Account is no longer active.'), {
      status: 401,
      code: 'SESSION_ENDED',
    });
  if (Number(users[0].role_id)!==Number(claims.role_id)) throw Object.assign(Error('Account permissions changed. Refresh your sign-in.'),{status:401,code:'TOKEN_REFRESH_REQUIRED'});
  if(s.branch_id){if(Number(s.branch_id)!==Number(users[0].branch_id))throw Object.assign(Error('Branch access changed.'),{status:401,code:'SESSION_ENDED'});await require('./sessionSecurity').branchAccess(req.db,claims.id);}
  req.sessionUser = users[0];
  req.loginSession = s;
  if (Date.now() - Number(s.last_active_ms) > 60000)
    await req.db.query(
      'UPDATE login_sessions SET last_active_ms=? WHERE id=? AND ended_ms IS NULL',
      [Date.now(), s.id]
    );
}
function present(s, currentId) {
  const iso = (v) => (v == null ? null : new Date(Number(v)).toISOString());
  return {
    id: s.id,
    user_id: s.user_id,
    full_name: s.full_name,
    role_name: s.role_name,
    current: s.id === currentId,
    signed_in_at: iso(s.signed_in_ms),
    last_active_at: iso(s.last_active_ms),
    expires_at: iso(s.expires_ms),
    ended_at: iso(s.ended_ms),
    status: s.ended_ms
      ? s.end_reason === 'logout'
        ? 'Signed out'
        : 'Revoked'
      : s.expires_ms && Number(s.expires_ms) <= Date.now()
        ? 'Expired'
        : 'Active',
    ip: s.ip,
    browser: s.browser,
    device: s.device,
    legacy: Boolean(s.legacy),
    user_agent: s.user_agent,
    revocation_reason: s.end_reason,
    branch_id:s.branch_id,branch_label:s.branch_label,
    locality:s.locality || require('./locality')(s.latitude,s.longitude)?.label || null,
    location: {
      latitude: s.latitude,
      longitude: s.longitude,
      accuracy: s.accuracy,
      status: s.location_reason,
      captured_at: iso(s.location_ms),
      source: s.location_reason === 'recorded' ? 'Browser geolocation' : null,
    },
  };
}
module.exports = { ensure, create, validate, present, location, agent, schema };
