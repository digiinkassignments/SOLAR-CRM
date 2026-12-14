const crypto = require('crypto');
const dns = require('dns').promises;
const net = require('net');
const nodemailer = require('nodemailer');
const security = require('../utils/integrationSecurity');
const ready = new WeakMap();
const fail = (message, code = 'SMTP_NOT_CONFIGURED', status = 503) => {
  throw Object.assign(Error(message), {
    code,
    status
  });
};
const email = value => typeof value === 'string' && value.length <= 254 && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(value);
const clean = value => String(value || '').replace(/[\r\n]/g, ' ').trim();
function publicIp(ip) {
  if (net.isIP(ip) === 4) {
    const [a, b] = ip.split('.').map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a === 100 && b >= 64 && b <= 127 || a === 198 && [18, 19].includes(b));
  }
  // Only global unicast IPv6. IPv4-mapped, link-local and unique-local are excluded.
  return net.isIP(ip) === 6 && /^[23][0-9a-f]{3}:/i.test(ip) && !/^2001:db8:/i.test(ip);
}
async function ensure(db) {
  if (!db) fail('A company workspace is required.', 'SMTP_TENANT_REQUIRED');
  if (!ready.has(db)) ready.set(db, (async () => {
    await db.query(`CREATE TABLE IF NOT EXISTS crm_tenant_mail_settings(id TINYINT PRIMARY KEY,config_json TEXT NOT NULL,secrets_encrypted TEXT NOT NULL,enabled TINYINT NOT NULL DEFAULT 0,revision INT NOT NULL DEFAULT 1,verified_at DATETIME NULL,last_error VARCHAR(80) NULL,last_attempt_at DATETIME NULL,last_test_at DATETIME NULL,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB`);
    await db.query(`CREATE TABLE IF NOT EXISTS crm_tenant_mail_events(id BIGINT AUTO_INCREMENT PRIMARY KEY,category VARCHAR(40) NOT NULL,recipient VARCHAR(500) NOT NULL,subject VARCHAR(255) NOT NULL,status VARCHAR(24) NOT NULL,error_code VARCHAR(80) NULL,message_id VARCHAR(255) NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,INDEX mail_recent(created_at)) ENGINE=InnoDB`);
  })().catch(e => {
    ready.delete(db);
    throw e;
  }));
  return ready.get(db);
}
async function context(db) {
  const [[row]] = await db.query('SELECT DATABASE() AS tenant_database');
  if (!/^db_client_\w+$|^qa_\w+$/.test(row?.tenant_database || '')) fail('A company workspace is required.', 'SMTP_TENANT_REQUIRED');
  return row.tenant_database + ':tenant-smtp';
}
async function load(db) {
  await ensure(db);
  const [[row]] = await db.query('SELECT * FROM crm_tenant_mail_settings WHERE id=1');
  if (row) return {
    ...row,
    config: JSON.parse(row.config_json),
    secrets: security.decrypt(row.secrets_encrypted, await context(db))
  };
  const [[legacy]] = await db.query('SELECT * FROM settings ORDER BY id LIMIT 1');
  if (legacy?.smtp_host && legacy.smtp_username && legacy.smtp_password) {
    let config;
    try {
      config = validate({
        host: legacy.smtp_host,
        port: legacy.smtp_port,
        encryption: String(legacy.smtp_encryption || (Number(legacy.smtp_port)===465?'SSL':'TLS')).toUpperCase(),
        username: legacy.smtp_username,
        from_email: email(legacy.smtp_username) ? legacy.smtp_username : legacy.company_email,
        from_name: legacy.company_name || 'Solar CRM'
      });
    } catch {
      return null;
    }
    const encrypted = security.encrypt({
      password: legacy.smtp_password
    }, await context(db));
    const c = await db.getConnection();
    try {
      await c.beginTransaction();
      await c.query('INSERT IGNORE INTO crm_tenant_mail_settings(id,config_json,secrets_encrypted,enabled) VALUES (1,?,?,1)', [JSON.stringify(config), encrypted]);
      await c.query('UPDATE settings SET smtp_password=NULL WHERE id=? AND smtp_password=?', [legacy.id, legacy.smtp_password]);
      await c.commit();
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
    const [[saved]] = await db.query('SELECT * FROM crm_tenant_mail_settings WHERE id=1');
    return {
      ...saved,
      config: JSON.parse(saved.config_json),
      secrets: security.decrypt(saved.secrets_encrypted, await context(db))
    };
  }
  return null;
}
function validate(input) {
  const host = clean(input.host).toLowerCase();
  if (host.length > 253 || !host.includes('.') || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host) || net.isIP(host) || host.endsWith('.local') || host.includes('..')) fail('Enter your provider SMTP hostname.', 'SMTP_INVALID_SETTINGS', 400);
  const port = Number(input.port);
  if (![465, 587, 2525, 25].includes(port)) fail('Choose SMTP port 465, 587, 2525 or 25.', 'SMTP_INVALID_SETTINGS', 400);
  if (!['TLS', 'SSL'].includes(input.encryption) || input.encryption === 'SSL' && port !== 465 || input.encryption === 'TLS' && port === 465) fail('Use SSL with port 465, or TLS with port 587, 2525 or 25.', 'SMTP_INVALID_SETTINGS', 400);
  const username = clean(input.username),
    from_email = clean(input.from_email),
    from_name = clean(input.from_name),
    reply_to = clean(input.reply_to) || from_email;
  if (!username || username.length > 320 || !email(from_email) || !email(reply_to) || !from_name || from_name.length > 150) fail('Enter a sender name, valid sender/reply email and SMTP username.', 'SMTP_INVALID_SETTINGS', 400);
  return {
    host,
    port,
    encryption: input.encryption,
    username,
    from_email,
    from_name,
    reply_to
  };
}
const version = row => row ? String(row.revision) : 'new';
function publicRow(row) {
  return {
    version: version(row),
    config: row?.config || {
      host: '',
      port: 587,
      encryption: 'TLS',
      username: '',
      from_email: '',
      from_name: '',
      reply_to: ''
    },
    enabled: !!row?.enabled,
    has_password: !!row?.secrets.password,
    verified_at: row?.verified_at || null,
    last_error: row?.last_error || null,
    last_attempt_at: row?.last_attempt_at || null
  };
}
async function workspace(db) {
  const row = await load(db);
  const [events] = await db.query('SELECT id,category,recipient,subject,status,error_code,created_at FROM crm_tenant_mail_events ORDER BY id DESC LIMIT 20');
  return {
    ...publicRow(row),
    events
  };
}
async function save(db, body) {
  const previous = await load(db);
  if (body.version !== version(previous)) fail('Email settings changed. Reload before saving.', 'SMTP_SETTINGS_CONFLICT', 409);
  const config = validate(body.config || {}),
    password = body.password;
  if (password != null && (typeof password !== 'string' || password.length > 4096 || /[\r\n]/.test(password))) fail('Enter a valid SMTP password/app password.', 'SMTP_INVALID_SETTINGS', 400);
  const secrets = {
    password: password || previous?.secrets.password
  };
  if (!secrets.password) fail('Add your SMTP password/app password.', 'SMTP_INVALID_SETTINGS', 400);
  const encrypted = security.encrypt(secrets, await context(db));
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [[current]] = await c.query('SELECT revision FROM crm_tenant_mail_settings WHERE id=1 FOR UPDATE');
    if ((current ? String(current.revision) : 'new') !== body.version) fail('Email settings changed. Reload before saving.', 'SMTP_SETTINGS_CONFLICT', 409);
    await c.query(`INSERT INTO crm_tenant_mail_settings(id,config_json,secrets_encrypted,enabled) VALUES (1,?,?,?) ON DUPLICATE KEY UPDATE config_json=VALUES(config_json),secrets_encrypted=VALUES(secrets_encrypted),enabled=VALUES(enabled),revision=revision+1,verified_at=NULL,last_error=NULL`, [JSON.stringify(config), encrypted, body.enabled === true ? 1 : 0]);
    // SMTP is only edited through this encrypted service. Remove old plaintext credentials.
    const [legacyColumns] = await c.query("SHOW COLUMNS FROM settings LIKE 'smtp_password'");
    if (legacyColumns.length) await c.query("UPDATE settings SET smtp_password=?",[legacyColumns[0].Null==='NO'?'':null]);
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
  return workspace(db);
}
function errorCode(e) {
  if (['ETIMEDOUT', 'ECONNRESET', 'ESOCKET', 'EPIPE', 'ECONNABORTED'].includes(e.code)) return 'SMTP_DELIVERY_UNCERTAIN';
  if (e.code === 'EAUTH') return 'SMTP_AUTH_FAILED';
  if (['EDNS', 'ENOTFOUND', 'EAI_AGAIN'].includes(e.code)) return 'SMTP_HOST_UNAVAILABLE';
  if (['ECONNECTION', 'ECONNREFUSED'].includes(e.code)) return 'SMTP_CONNECTION_FAILED';
  if (e.code?.startsWith('SMTP_')) return e.code;
  return 'SMTP_DELIVERY_FAILED';
}
function message(code) {
  return {
    SMTP_NOT_CONFIGURED: 'Configure your company email in Settings > SMTP & Email before sending.',
    SMTP_PAUSED: 'Company email is paused. Enable it in Settings > SMTP & Email.',
    SMTP_AUTH_FAILED: 'SMTP sign-in failed. Check your username and app password.',
    SMTP_HOST_UNAVAILABLE: 'SMTP host could not be reached. Check the hostname and retry.',
    SMTP_CONNECTION_FAILED: 'SMTP connection failed. Check the port, encryption and provider access.',
    SMTP_DELIVERY_UNCERTAIN: 'The SMTP connection ended before delivery was confirmed. Check your mailbox before sending again.',
    SMTP_PRIVATE_HOST: 'Use a publicly reachable SMTP provider hostname.',
    SMTP_SETTINGS_CONFLICT: 'Email settings changed. Reload and retry.',
    SMTP_REJECTED: 'The provider did not accept this recipient. Check sender authorisation and recipient.'
  }[code] || 'Company email could not be sent. Check SMTP settings and recent delivery activity.';
}
async function transport(row, options = {}) {
  let addresses;
  try {
    addresses = await (options.lookup || dns.lookup)(row.config.host, {
      all: true
    });
  } catch {
    fail(message('SMTP_HOST_UNAVAILABLE'), 'SMTP_HOST_UNAVAILABLE');
  }
  if (!addresses.length || addresses.some(a => !publicIp(a.address))) fail(message('SMTP_PRIVATE_HOST'), 'SMTP_PRIVATE_HOST', 400);
  const cfg = row.config;
  return (options.createTransport || nodemailer.createTransport)({
    host: addresses[0].address,
    port: cfg.port,
    secure: cfg.encryption === 'SSL',
    requireTLS: cfg.encryption === 'TLS',
    tls: {
      servername: cfg.host,
      rejectUnauthorized: true
    },
    auth: {
      user: cfg.username,
      pass: row.secrets.password
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    disableFileAccess: true,
    disableUrlAccess: true
  });
}
async function record(db, row, payload, status, code, id, category) {
  // An accepted send must not become a retry just because activity recording failed.
  try {
    await db.query('INSERT INTO crm_tenant_mail_events(category,recipient,subject,status,error_code,message_id) VALUES (?,?,?,?,?,?)', [clean(category).slice(0, 40) || 'business', clean(typeof payload.to === 'string' ? payload.to : JSON.stringify(payload.to)).slice(0, 500), clean(payload.subject).slice(0, 255), status, code || null, id || null]);
    await db.query('UPDATE crm_tenant_mail_settings SET last_attempt_at=NOW(),last_error=? WHERE id=1 AND revision=?', [code || null, row.revision]);
  } catch (e) {
    console.error('Tenant mail activity deferred:', e.code || 'WRITE_FAILED');
  }
}
async function mailer(db, options = {}) {
  const row = await load(db);
  if (!row) fail(message('SMTP_NOT_CONFIGURED'));
  if (!row.enabled && !options.allowPaused) fail(message('SMTP_PAUSED'), 'SMTP_PAUSED');
  return {
    company: row.config.from_name,
    async send(payload, category = 'business') {
      let result;
      try {
        const sender = await transport(row, options);
        const safe = {
          ...payload,
          from: {
            name: row.config.from_name,
            address: row.config.from_email
          },
          replyTo: row.config.reply_to,
          sender: row.config.from_email
        };
        delete safe.envelope;
        result = await sender.sendMail(safe);
        if (!result?.accepted?.length || result.rejected?.length) fail(message('SMTP_REJECTED'), 'SMTP_REJECTED', 502);
      } catch (e) {
        const code = errorCode(e);
        await record(db, row, payload, code === 'SMTP_DELIVERY_UNCERTAIN' ? 'uncertain' : 'failed', code, null, category);
        fail(message(code), code, e.status || 502);
      }
      await record(db, row, payload, 'accepted', null, result.messageId, category);
      return result;
    }
  };
}
async function verify(db, options = {}) {
  const row = await load(db);
  if (!row) fail(message('SMTP_NOT_CONFIGURED'));
  try {
    const sender = await transport(row, options);
    await sender.verify();
    await db.query('UPDATE crm_tenant_mail_settings SET verified_at=NOW(),last_error=NULL,last_attempt_at=NOW() WHERE id=1 AND revision=?', [row.revision]);
    return workspace(db);
  } catch (e) {
    const code = errorCode(e);
    await db.query('UPDATE crm_tenant_mail_settings SET verified_at=NULL,last_error=?,last_attempt_at=NOW() WHERE id=1 AND revision=?', [code, row.revision]);
    fail(message(code), code, 502);
  }
}
async function testEmail(db, to, options = {}) {
  if (!(await load(db))) fail(message('SMTP_NOT_CONFIGURED'));
  if (!email(to)) fail('Enter a valid test recipient.', 'SMTP_INVALID_RECIPIENT', 400);
  const [claim] = await db.query('UPDATE crm_tenant_mail_settings SET last_test_at=NOW() WHERE id=1 AND (last_test_at IS NULL OR last_test_at<DATE_SUB(NOW(),INTERVAL 30 SECOND))');
  if (!claim.affectedRows) fail('Wait 30 seconds before sending another test.', 'SMTP_TEST_RATE_LIMIT', 429);
  const sender = await mailer(db, options);
  return sender.send({
    to,
    subject: 'Your company email connection is working',
    text: `This test was sent using ${sender.company}'s saved CRM email connection. Future business emails use this company sender. SMTP acceptance does not confirm inbox placement.`
  }, 'connection_test');
}
async function configured(db) {
  const row = await load(db);
  return !!row?.enabled;
}
async function retryFailed(db) {
  const row = await load(db);
  if (!row?.enabled || !row.verified_at || row.last_error) fail('Enable and verify your company email connection before retrying.', 'SMTP_NOT_CONFIGURED', 400);
  const [tables] = await db.query("SELECT TABLE_NAME AS name FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE()");
  const present = new Set(tables.map(t => t.name));
  const codes = ['SMTP_AUTH_FAILED', 'SMTP_NOT_CONFIGURED', 'SMTP_PAUSED', 'SMTP_HOST_UNAVAILABLE', 'SMTP_CONNECTION_FAILED', 'SMTP_PRIVATE_HOST', 'SMTP_REJECTED', 'EAUTH', 'ECONNREFUSED', 'ENOTFOUND', 'EDNS'];
  let count = 0;
  for (const [table, state, attemptTime] of [['crm_calendar_jobs', 'state', 'available_ms'], ['crm_followup_mail_jobs', 'state', 'available_ms'], ['crm_admin_mail_jobs', 'status', 'available_at'], ['crm_customer_welcome_mail', 'status', 'last_attempt_at'], ['crm_greeting_deliveries', 'status', 'last_attempt_at']]) {
    if (!present.has(table)) continue;
    const timestamp = attemptTime === 'available_ms' ? 'UNIX_TIMESTAMP(CURRENT_TIMESTAMP(3))*1000' : attemptTime === 'available_at' ? 'NOW()' : 'DATE_SUB(NOW(),INTERVAL 2 HOUR)';
    const [result] = await db.query(`UPDATE ${table} SET ${state}='${table === 'crm_greeting_deliveries' ? 'failed' : 'queued'}',attempts=0,last_error=NULL,${attemptTime}=${timestamp} WHERE ${state}='failed' AND last_error IN (?)`, [codes]);
    count += result.affectedRows;
  }
  return count;
}
module.exports = {
  ensure,
  load,
  validate,
  workspace,
  save,
  mailer,
  verify,
  testEmail,
  configured,
  errorCode,
  message,
  publicIp,
  email,
  transport,
  retryFailed
};
