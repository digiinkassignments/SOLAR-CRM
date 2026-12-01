const assert = require('node:assert/strict');
if (process.env.RUN_GST_RULES_QA !== '1') throw new Error('Set RUN_GST_RULES_QA=1 to reset only the two GST policy tables in the dedicated QA database.');
const root = process.env.GST_RULES_BACKEND_ROOT || require('node:path').resolve(__dirname, '../..');
process.chdir(root);
require(root + '/node_modules/dotenv').config({ quiet: true });
const mysql = require(root + '/node_modules/mysql2/promise');
const express = require(root + '/node_modules/express');
const rules = require(root + '/services/customerTypeGstRules');
const db = mysql.createPool({ host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: 'crm_lead_phase6_20261127', dateStrings: true });
let server;
(async () => {
  for (const table of ['crm_customer_type_gst_rule_audit', 'crm_customer_type_gst_rules']) {
    await db.query('TRUNCATE TABLE ' + table).catch(error => { if (error.code !== 'ER_NO_SUCH_TABLE') throw error; });
  }
  await rules.ensure(db);
  const admin = { id: 1, role_id: 1 };
  let rows = await rules.list(db);
  assert.equal(rows.length, 3);
  assert.equal(rows.find(x => x.customer_type === 'Residential').enabled, false);
  assert.equal(rows.find(x => x.customer_type === 'Commercial').gst_applicable, true);
  assert.equal(rows.find(x => x.customer_type === 'Industrial').gst_applicable, true);
  console.log('PASS defaults and residential pending acknowledgement');
  const residential = () => rows.find(x => x.customer_type === 'Residential');
  const payload = () => ({ gst_applicable: false, version: residential().version, reason: 'CA-confirmed company policy' });
  for (const body of [payload(), { ...payload(), ca_confirmed: true }, { ...payload(), ca_confirmed: true, acknowledgement_name: 'QA Admin', reason: '' }]) {
    await assert.rejects(rules.update(db, 'Residential', body, admin), e => e.status === 400);
  }
  rows = await rules.update(db, 'Residential', { ...payload(), ca_confirmed: true, acknowledgement_name: 'QA Admin' }, admin);
  assert.equal(residential().enabled, true);
  assert.equal(residential().ca_acknowledged_name, 'QA Admin');
  assert.ok(residential().ca_acknowledged_at.endsWith('Z'));
  console.log('PASS CA checkbox/name/reason required and acknowledgement retained');
  const savedTime = residential().ca_acknowledged_at;
  rows = await rules.update(db, 'Residential', { gst_applicable: true, version: residential().version, reason: 'Updated CA instruction' }, admin);
  rows = await rules.update(db, 'Residential', payload(), admin);
  assert.equal(residential().ca_acknowledged_at, savedTime);
  assert.equal(residential().ca_acknowledged_name, 'QA Admin');
  console.log('PASS first acknowledgement retained across later changes');
  const commercial = rows.find(x => x.customer_type === 'Commercial');
  const race = await Promise.allSettled([1, 2].map(() => rules.update(db, 'Commercial', { gst_applicable: false, version: commercial.version, reason: 'QA concurrent policy change' }, admin)));
  assert.equal(race.filter(x => x.status === 'fulfilled').length, 1);
  assert.equal(race.find(x => x.status === 'rejected').reason.status, 409);
  console.log('PASS concurrent edits require refresh; no lost update');
  const [[before]] = await db.query("SELECT * FROM crm_customer_type_gst_rules WHERE customer_type='Industrial'");
  const broken = { query: (...args) => db.query(...args), getConnection: async () => {
    const c = await db.getConnection();
    return { beginTransaction: () => c.beginTransaction(), commit: () => c.commit(), rollback: () => c.rollback(), release: () => c.release(), query: (sql, values) => {
      if (sql.startsWith('INSERT INTO crm_customer_type_gst_rule_audit')) throw new Error('Fixture audit failure');
      return c.query(sql, values);
    } };
  } };
  await assert.rejects(rules.update(broken, 'Industrial', { gst_applicable: false, version: before.version, reason: 'QA rollback' }, admin));
  const [[after]] = await db.query("SELECT * FROM crm_customer_type_gst_rules WHERE customer_type='Industrial'");
  assert.equal(after.gst_applicable, before.gst_applicable);
  assert.equal(after.version, before.version);
  const [audit] = await db.query('SELECT * FROM crm_customer_type_gst_rule_audit');
  assert.equal(audit.length, 4);
  assert.ok(audit.every(x => x.actor_id === 1 && x.reason && x.old_value && x.new_value));
  console.log('PASS rule and audit atomic rollback; actor/old/new/reason/time retained');
  const app = express();
  app.use(express.json(), (req, res, next) => { req.db = db; req.user = { id: 1, role_id: Number(req.headers['x-qa-role']) }; next(); });
  app.get('/rules', rules.handler('list'));
  app.get('/audit', rules.handler('audit'));
  app.put('/rules/:type', rules.handler('update'));
  server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  for (const role of [2, 3, 4, 5, 6, 7]) for (const [path, method] of [['/rules', 'GET'], ['/audit', 'GET'], ['/rules/Residential', 'PUT']]) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, { method, headers: { 'x-qa-role': role } });
    assert.equal(response.status, 403);
  }
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/audit', { headers: { 'x-qa-role': 1 } });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.data.length, 4);
  assert.ok(body.data[0].created_at.endsWith('Z'));
  console.log('PASS Super Admin-only read/write/audit and UTC timestamps');
  console.log('ALL GST PHASE 1 CHECKS PASSED');
})().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(async () => { if (server) server.close(); await db.end(); process.exit(process.exitCode || 0); });
