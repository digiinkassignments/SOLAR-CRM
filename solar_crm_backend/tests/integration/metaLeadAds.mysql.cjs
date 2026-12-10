const assert = require('node:assert/strict'),
  path = require('node:path');
if (process.env.RUN_META_QA !== '1') {
  console.log('Set RUN_META_QA=1 for isolated QA.');
  process.exit(0);
}
const root = process.argv[2] || path.resolve(__dirname, '../..');
require(path.join(root, 'node_modules/dotenv')).config({
  path: process.env.QA_ENV_PATH || path.join(root, '.env'),
  quiet: true
});
const mysql = require(path.join(root, 'node_modules/mysql2/promise'));
const name = 'qa_meta_' + Date.now();
let admin, db;
let checks = 0;
const check = (condition, label) => {
  assert.ok(condition, label);
  checks++;
};
(async () => {
  admin = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 3306
  });
  await admin.query(`CREATE DATABASE ${name}`);
  const [tables] = await admin.query('SHOW TABLES FROM db_client_001');
  for (const row of tables) {
    const table = Object.values(row)[0];
    if (!/^crm_audit_/.test(table)) await admin.query(`CREATE TABLE ${name}.\`${table}\` LIKE db_client_001.\`${table}\``);
  }
  db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: name,
    port: Number(process.env.DB_PORT) || 3306,
    connectionLimit: 5
  });
  async function seed(table, values) {
    const [cols] = await db.query(`SHOW COLUMNS FROM \`${table}\``);
    const data = {
      ...values
    };
    for (const c of cols) if (c.Null === 'NO' && c.Default === null && !/auto_increment|GENERATED/i.test(c.Extra) && !(c.Field in data)) data[c.Field] = c.Type.startsWith('enum(') ? c.Type.match(/'([^']+)'/)[1] : /date|timestamp/.test(c.Type) ? '2026-12-09' : /int|decimal|float|double/.test(c.Type) ? 0 : /json/.test(c.Type) ? '{}' : `QA-${values.id}-${c.Field}`.slice(0, Number(c.Type.match(/\((\d+)\)/)?.[1] || 100));
    await db.query(`INSERT INTO \`${table}\` SET ?`, [data]);
  }
  await seed('roles',{id:1,role_name:'Super Admin',status:'Active'});
  await seed('roles',{id:3,role_name:'Sales',status:'Active'});
  for(const [id,role_id,status,is_deleted] of [[1,1,'Active',0],[2,3,'Active',0],[3,1,'Inactive',0],[4,1,'Active',1]])await seed('users',{id,role_id,status,is_deleted,full_name:'QA User '+id,email:'qa'+id+'@invalid.test'});
  require.cache[require.resolve(path.join(root, 'config/db'))] = {
    exports: {
      db
    }
  };
  const ads = require(path.join(root, 'services/metaLeadAds')),
    queue = require(path.join(root, 'services/metaLeadQueue')),
    sec = require(path.join(root, 'utils/integrationSecurity'));
  await db.query(`CREATE TABLE IF NOT EXISTS crm_integrations(provider VARCHAR(32) PRIMARY KEY,config_json TEXT NOT NULL,secrets_encrypted TEXT NOT NULL,enabled TINYINT DEFAULT 0,verified_at DATETIME,last_event_at DATETIME,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`);
  await db.query(`CREATE TABLE IF NOT EXISTS crm_integration_events(id BIGINT AUTO_INCREMENT PRIMARY KEY,provider VARCHAR(32),external_id VARCHAR(191),event_type VARCHAR(40),status VARCHAR(40),lead_id INT,detail TEXT,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY(provider,external_id))`);
  const settings = {
    version: 1,
    pages: [{
      id: '123',
      name: 'QA Page'
    }],
    form_mode: 'all',
    selected_form_ids: [],
    mapping: {},
    forms: {},
    include_answers: true
  };
  await db.query("INSERT INTO crm_integrations(provider,config_json,secrets_encrypted,enabled) VALUES ('meta_ads',?,?,1)", [JSON.stringify({
    api_version: 'v26.0',
    page_id: '123',
    lead_ads: settings
  }), sec.encrypt({
    access_token: 'QA',
    app_secret: 'QA',
    webhook_key: 'qa-verify-token-long'
  }, '991:meta_ads')]);
  const original = global.fetch;
  let fail = false,
    bad = false,
    phone = '9876512345';
  global.fetch = async url => {
    if (fail) throw Error('Mock outage');
    return {
      ok: true,
      json: async () => ({
        id: new URL(url).pathname.split('/').pop(),
        field_data: [{
          name: 'full_name',
          values: ['QA Meta Customer']
        }, {
          name: 'phone_number',
          values: [bad ? 'invalid' : phone]
        }, {
          name: 'city',
          values: ['Jaipur']
        }]
      })
    };
  };
  async function enqueue(id, form = '555', page = '123') {
    return queue.enqueue({
      db
    }, await ads.load(db, 991), page, {
      leadgen_id: id,
      form_id: form
    });
  }
  async function job(id) {
    return (await db.query('SELECT * FROM crm_meta_lead_jobs WHERE leadgen_id=?', [id]))[0][0];
  }
  await enqueue('1001');
  await queue.processTenant(db, 991);
  check((await job('1001')).status === 'imported', 'Queue creates real CRM lead');
  const [[lead]] = await db.query('SELECT * FROM leads WHERE id=?', [(await job('1001')).lead_id]);
  check(lead.customer_name === 'QA Meta Customer' && lead.city === 'Jaipur' && lead.lead_source === 'Meta Ads', 'Mapped contact and source persisted');
  await enqueue('1001');
  await queue.processTenant(db, 991);
  check((await db.query('SELECT COUNT(*) n FROM leads'))[0][0].n === 1, 'Webhook replay idempotent');
  await enqueue('1002', '999');
  await queue.processTenant(db, 991);
  check((await job('1002')).status === 'linked_existing', 'New form auto included, existing contact linked');
  check(!(await enqueue('1003', '555', '999')), 'Foreign Page rejected');
  fail = true;
  await enqueue('1004');
  await queue.processTenant(db, 991);
  check((await job('1004')).status === 'queued' && (await job('1004')).attempts === 1, 'Outage retained with retry');
  fail = false;
  await db.query("UPDATE crm_meta_lead_jobs SET next_attempt_at=NOW() WHERE leadgen_id='1004'");
  await Promise.all([queue.processTenant(db, 991), queue.processTenant(db, 991)]);
  check((await job('1004')).status === 'linked_existing', 'Concurrent worker retry safe');
  bad = true;
  await enqueue('1005');
  await queue.processTenant(db, 991);
  check((await job('1005')).status === 'rejected', 'Bad contact safely rejected');
  bad = false;
  phone = '9876512346';
  await queue.retry(db, '1005');
  await queue.processTenant(db, 991);
  check((await job('1005')).status === 'imported', 'Corrected rejected lead retries');
  await assert.rejects(() => queue.retry(db, '1005'), e => e.status === 409);
  checks++;
  await enqueue('1006');
  await db.query("UPDATE crm_integrations SET enabled=0 WHERE provider='meta_ads'");
  await queue.processTenant(db, 991);
  check((await job('1006')).status === 'queued', 'Pause retains queue');
  await db.query("UPDATE crm_integrations SET enabled=1 WHERE provider='meta_ads'");
  await queue.processTenant(db, 991);
  check((await job('1006')).status === 'linked_existing', 'Resume drains queue');
  const current = await ads.load(db, 991);
  await ads.save(db, 991, {
    version: ads.version(current),
    enabled: true,
    settings: {
      ...settings,
      form_mode: 'selected',
      selected_form_ids: ['555']
    },
    connection: {}
  });
  check(!(await enqueue('1007', '999')), 'Selected forms exclude other forms');
  const workspace = await queue.workspace(db, 991);
  check(workspace.total === 5 && !JSON.stringify(workspace).includes('access_token":"QA'), 'Safe activity workspace');
  const [alerts]=await db.query("SELECT * FROM notifications WHERE type='meta_lead_received'");
  check(alerts.length===2,'One alert per imported lead, none for replay/link/rejection');
  check(alerts.every(n=>n.user_id===1),'Only active non-deleted tenant admins receive unassigned alerts');
  check(alerts.every(n=>n.title==='New Meta Ads lead received'&&n.reference_id&&n.body.includes('QA Meta Customer')),'Notification has customer and actionable lead reference');
  global.fetch = original;
  console.log(checks + ' isolated MySQL Meta checks passed');
})().catch(e => {
  console.error(e.stack);
  process.exitCode = 1;
}).finally(async () => {
  if (db) await db.end();
  if (admin) {
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.end();
  }
});
