const security = require('../utils/integrationSecurity');
const ready = new WeakMap();
async function ensure(db) {
  if (!ready.has(db)) ready.set(db, (async () => {
    await db.query(`CREATE TABLE IF NOT EXISTS crm_ai_settings (
      id TINYINT PRIMARY KEY, enabled TINYINT NOT NULL DEFAULT 1, model VARCHAR(100) NOT NULL,
      secret_encrypted TEXT NULL, updated_by INT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB`);
    await db.query(`CREATE TABLE IF NOT EXISTS crm_ai_actions (
      id CHAR(36) PRIMARY KEY, actor_id INT NOT NULL, tenant_key VARCHAR(80) NOT NULL,
      payload JSON NOT NULL, expires_ms BIGINT NOT NULL, result_json JSON NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, completed_at DATETIME NULL,
      INDEX actor_actions(actor_id,created_at)
    ) ENGINE=InnoDB`);
  })().catch(e => { ready.delete(db); throw e; }));
  return ready.get(db);
}
const tenant = req => String(req.clientInfo?.id || 'local');
async function config(req) {
  await ensure(req.db);
  const [[row]] = await req.db.query('SELECT * FROM crm_ai_settings WHERE id=1');
  const key = row?.secret_encrypted ? security.decrypt(row.secret_encrypted, tenant(req)+':crm-assistant').key : process.env.GEMINI_API_KEY;
  return { enabled: row ? !!row.enabled : true, model: row?.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash', key: key || '' };
}
async function save(req) {
  await ensure(req.db);
  const old = await config(req), body = req.body || {};
  const model = String(body.model || old.model);
  if (!/^[a-zA-Z0-9.-]{1,100}$/.test(model)) throw Object.assign(new Error('Enter a valid Gemini model ID.'), { status: 400 });
  if (body.api_key != null && (typeof body.api_key !== 'string' || body.api_key.length > 2048)) throw Object.assign(new Error('Invalid API key.'), { status: 400 });
  const key = body.api_key?.trim();
  const [[row]] = await req.db.query('SELECT secret_encrypted FROM crm_ai_settings WHERE id=1');
  const encrypted = key ? security.encrypt({ key }, tenant(req)+':crm-assistant') : row?.secret_encrypted || null;
  await req.db.query('INSERT INTO crm_ai_settings(id,enabled,model,secret_encrypted,updated_by) VALUES (1,?,?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled),model=VALUES(model),secret_encrypted=VALUES(secret_encrypted),updated_by=VALUES(updated_by)',
    [body.enabled === false ? 0 : 1, model, encrypted, req.user.id]);
}
module.exports = { ensure, config, save, tenant };
