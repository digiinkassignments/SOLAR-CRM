const assert = require('node:assert/strict'),
  path = require('node:path');
if (process.env.RUN_TENANT_MAIL_QA !== '1') {
  console.log('Set RUN_TENANT_MAIL_QA=1 for isolated QA.');
  process.exit(0);
}
const root = process.argv[2] || path.resolve(__dirname, '../..');
require(path.join(root, 'node_modules/dotenv')).config({
  path: process.env.QA_ENV_PATH || path.join(root, '.env'),
  quiet: true
});
const mysql = require(path.join(root, 'node_modules/mysql2/promise'));
const names = ['qa_tenant_mail_' + Date.now() + '_a', 'qa_tenant_mail_' + Date.now() + '_b'];
let admin, db, other, server;
let checks = 0;
const check = (v, label) => {
  assert(v, label);
  checks++;
};
(async () => {
  admin = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 3306
  });
  for (const name of names) {
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.query(`CREATE TABLE ${name}.settings LIKE db_client_001.settings`);
    await admin.query(`CREATE TABLE ${name}.users LIKE db_client_001.users`);
  }
  const pool = name => mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 3306,
    database: name,
    connectionLimit: 4
  });
  db = pool(names[0]);
  other = pool(names[1]);
  async function seed(table, values) {
    const [cols] = await db.query(`SHOW COLUMNS FROM \`${table}\``);
    const data = {
      ...values
    };
    for (const c of cols) if (c.Null === 'NO' && c.Default === null && !/auto_increment|GENERATED/i.test(c.Extra) && !(c.Field in data)) data[c.Field] = c.Type.startsWith('enum(') ? c.Type.match(/'([^']+)'/)[1] : /date|timestamp/.test(c.Type) ? '2026-12-09' : /int|decimal|float|double/.test(c.Type) ? 0 : /json/.test(c.Type) ? '{}' : `QA-${values.id}-${c.Field}`.slice(0, Number(c.Type.match(/\((\d+)\)/)?.[1] || 100));
    await db.query(`INSERT INTO \`${table}\` SET ?`, [data]);
  }
  await db.query("ALTER TABLE settings ADD COLUMN smtp_encryption VARCHAR(10) NULL").catch(e => {
    if (e.code !== 'ER_DUP_FIELDNAME') throw e;
  });
  await seed('settings', {
    id: 1,
    company_name: 'Company A',
    company_email: 'a@client-a.test',
    smtp_host: 'smtp.client-a.test',
    smtp_port: '465',
    smtp_encryption: null,
    smtp_username: 'a@client-a.test',
    smtp_password: 'LEGACY_A_PRIVATE'
  });
  const [cols] = await other.query('SHOW COLUMNS FROM settings');
  await other.query('INSERT INTO settings SET ?', [{
    id: 1,
    company_name: 'Company B',
    ...Object.fromEntries(cols.filter(c => c.Null === 'NO' && c.Default === null && !/auto_increment|GENERATED/.test(c.Extra) && !['id', 'company_name'].includes(c.Field)).map(c => [c.Field, /int|decimal/.test(c.Type) ? 0 : /date|time/.test(c.Type) ? '2026-12-11' : 'QA']))
  }]);
  const mail = require(path.join(root, 'services/tenantMail')),
    security = require(path.join(root, 'utils/integrationSecurity'));
  const first = await mail.workspace(db);
  check(first.enabled && first.has_password && first.config.from_email === 'a@client-a.test' && first.config.encryption==='SSL', 'Legacy company SMTP preserved');
  const [[legacy]] = await db.query('SELECT smtp_password FROM settings WHERE id=1');
  check(!legacy.smtp_password, 'Legacy plaintext removed');
  const a = await mail.load(db);
  check(!a.secrets_encrypted.includes('LEGACY_A_PRIVATE'), 'Encrypted password persisted');
  const b = await mail.workspace(other);
  check(b.version === 'new' && !b.enabled, 'Other tenant has no inherited SMTP');
  process.env.MAIL_USER = 'platform@digiink.test';
  process.env.MAIL_PASS = 'PLATFORM_PRIVATE';
  process.env.MAIL_HOST = 'smtp.platform.test';
  await assert.rejects(() => mail.mailer(other), e => e.code === 'SMTP_NOT_CONFIGURED');
  checks++;
  const configB = {
    host: 'smtp.client-b.test',
    port: 587,
    encryption: 'TLS',
    username: 'b@client-b.test',
    from_email: 'b@client-b.test',
    from_name: 'Company B',
    reply_to: 'support@client-b.test'
  };
  await mail.save(other, {
    version: 'new',
    config: configB,
    password: 'B_PRIVATE',
    enabled: true
  });
  const bRow = await mail.load(other);
  check(bRow.secrets.password === 'B_PRIVATE', 'Tenant B own credentials');
  assert.throws(() => security.decrypt(a.secrets_encrypted, names[1] + ':tenant-smtp'));
  checks++;
  await mail.save(other, {
    version: String(bRow.revision),
    config: {
      ...configB,
      from_name: 'Company B Updated'
    },
    password: '',
    enabled: true
  });
  check((await mail.load(other)).secrets.password === 'B_PRIVATE', 'Blank password preserves encrypted value');
  await assert.rejects(() => mail.save(other, {
    version: 'new',
    config: configB,
    password: 'X',
    enabled: true
  }), e => e.status === 409);
  checks++;
  check(!JSON.stringify(await mail.workspace(other)).includes('B_PRIVATE'), 'Settings never return password');
  const deliveries = [];
  let mode = 'ok';
  const options = {
    lookup: async () => [{
      address: '93.184.216.34',
      family: 4
    }],
    createTransport: config => ({
      verify: async () => true,
      sendMail: async payload => {
        deliveries.push({
          config,
          payload
        });
        if (mode === 'auth') throw Object.assign(Error('B_PRIVATE'), {
          code: 'EAUTH'
        });
        if (mode === 'timeout') throw Object.assign(Error('B_PRIVATE'), {
          code: 'ETIMEDOUT'
        });
        if (mode === 'reject') return {
          accepted: [],
          rejected: ['customer@test.invalid']
        };
        return {
          accepted: ['customer@test.invalid'],
          rejected: [],
          messageId: 'qa-mail'
        };
      }
    })
  };
  await (await mail.mailer(db, options)).send({
    to: 'customer@test.invalid',
    subject: 'A proposal',
    from: 'platform@digiink.test',
    replyTo: 'platform@digiink.test',
    envelope: {
      from: 'bad@invalid.test'
    }
  }, 'quotation');
  await (await mail.mailer(other, options)).send({
    to: 'customer@test.invalid',
    subject: 'B invoice'
  }, 'invoice');
  check(deliveries[0].payload.from.address === 'a@client-a.test' && deliveries[0].config.auth.pass === 'LEGACY_A_PRIVATE', 'Tenant A sender and auth');
  check(deliveries[1].payload.from.address === 'b@client-b.test' && deliveries[1].config.auth.pass === 'B_PRIVATE', 'Tenant B sender and auth');
  check(deliveries[1].payload.replyTo === 'support@client-b.test' && !deliveries[0].payload.envelope, 'No global sender/reply/envelope override');
  check(deliveries[0].config.tls.servername === 'smtp.client-a.test' && deliveries[0].config.secure && deliveries[1].config.requireTLS && deliveries[0].config.host === '93.184.216.34', 'TLS verified against host, DNS address pinned');
  mode = 'auth';
  await assert.rejects(() => (async () => (await mail.mailer(other, options)).send({
    to: 'customer@test.invalid',
    subject: 'Failure'
  }))(), e => e.code === 'SMTP_AUTH_FAILED' && !e.message.includes('B_PRIVATE'));
  checks++;
  mode = 'timeout';
  await assert.rejects(() => (async () => (await mail.mailer(other, options)).send({
    to: 'customer@test.invalid',
    subject: 'Uncertain'
  }))(), e => e.code === 'SMTP_DELIVERY_UNCERTAIN');
  checks++;
  const events = (await mail.workspace(other)).events;
  check(events.some(e => e.status === 'uncertain') && events.some(e => e.status === 'failed') && !JSON.stringify(events).includes('B_PRIVATE'), 'Safe failed/uncertain delivery history');
  mode = 'reject';
  await assert.rejects(() => (async () => (await mail.mailer(other, options)).send({
    to: 'customer@test.invalid',
    subject: 'Rejected'
  }))(), e => e.code === 'SMTP_REJECTED');
  checks++;
  mode = 'ok';
  await mail.verify(other, options);
  check(!!(await mail.workspace(other)).verified_at, 'Connection verification stored');
  await mail.testEmail(other, 'qa@invalid.test', options);
  await assert.rejects(() => mail.testEmail(other, 'qa@invalid.test', options), e => e.status === 429);
  checks++;
  await assert.rejects(() => mail.transport(bRow, {
    ...options,
    lookup: async () => [{
      address: '127.0.0.1',
      family: 4
    }]
  }), e => e.code === 'SMTP_PRIVATE_HOST');
  checks++;
  for (const host of ['localhost', '127.0.0.1', 'smtp.local', 'http://smtp.test']) assert.throws(() => mail.validate({
    ...configB,
    host
  }));
  checks++;
  await other.query("CREATE TABLE crm_admin_mail_jobs(id INT AUTO_INCREMENT PRIMARY KEY,status VARCHAR(20),attempts INT,last_error VARCHAR(80),available_at DATETIME)");
  await other.query("INSERT INTO crm_admin_mail_jobs(status,attempts,last_error) VALUES ('failed',3,'SMTP_AUTH_FAILED'),('uncertain',1,'SMTP_DELIVERY_UNCERTAIN'),('sent',1,NULL),('failed',3,'SMTP_DELIVERY_UNCERTAIN')");
  check((await mail.retryFailed(other)) === 1, 'Only definite failed jobs queued on explicit retry');
  const [retryRows] = await other.query('SELECT * FROM crm_admin_mail_jobs ORDER BY id');
  check(retryRows[0].status === 'queued' && retryRows[0].attempts === 0 && retryRows[1].status === 'uncertain' && retryRows[2].status === 'sent' && retryRows[3].status === 'failed', 'Accepted/uncertain deliveries are not replayed');
  check((await mail.retryFailed(other)) === 0, 'Retry action is repeat-safe');
  const latest = await mail.load(other);
  await mail.save(other, {
    version: String(latest.revision),
    config: configB,
    password: '',
    enabled: false
  });
  await assert.rejects(() => mail.mailer(other), e => e.code === 'SMTP_PAUSED');
  checks++;
  const express = require(path.join(root, 'node_modules/express')),
    jwt = require(path.join(root, 'node_modules/jsonwebtoken'));
  process.env.JWT_SECRET = 'tenant-mail-fixture';
  require.cache[require.resolve(path.join(root, 'config/db'))] = {
    exports: {
      db
    }
  };
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    req.db = req.headers['x-qa-tenant'] === 'b' ? other : db;
    req.clientInfo = {
      id: 991
    };
    req.sessionValidated = true;
    next();
  });
  app.use('/api/settings/smtp', require(path.join(root, 'middleware/authMiddleware')).verifyToken, require(path.join(root, 'routes/tenantMailRoutes')));
  server = await new Promise(resolve => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/settings/smtp';
  const headers = role => ({
    Authorization: 'Bearer ' + jwt.sign({
      id: 1,
      role_id: role,
      client_id: 991
    }, process.env.JWT_SECRET)
  });
  check((await fetch(url)).status === 401, 'Unauthenticated settings denied');
  check((await fetch(url, {
    headers: headers(3)
  })).status === 403, 'Sales cannot read SMTP credentials/status');
  const response = await (await fetch(url, {
    headers: {
      ...headers(1),
      'x-qa-tenant': 'b'
    }
  })).json();
  check(response.data.config.from_email === 'b@client-b.test' && !JSON.stringify(response).includes('B_PRIVATE'), 'API is tenant-specific and secret-free');
  console.log(checks + ' isolated MySQL tenant mail checks passed');
})().catch(e => {
  console.error(e.stack);
  process.exitCode = 1;
}).finally(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  if (db) await db.end();
  if (other) await other.end();
  if (admin) {
    for (const n of names) await admin.query(`DROP DATABASE IF EXISTS ${n}`);
    await admin.end();
  }
});
