'use strict';
// Explicitly isolated local QA only. Never reads application .env or customer data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
if (process.env.RUN_HANDOVER_RULES_QA !== '1') throw Error('Set RUN_HANDOVER_RULES_QA=1');
const name = 'qa_handover_rules_' + Date.now();
let admin, db, checks = 0;
const check = (value, message) => { assert.ok(value, message); checks++; };
(async () => {
  const config = { host: '127.0.0.1', port: 3317, user: 'root', password: '' };
  admin = await mysql.createConnection({ ...config, multipleStatements: true });
  await admin.query('CREATE DATABASE ' + name);
  await admin.query('USE ' + name);
  await admin.query('SET FOREIGN_KEY_CHECKS=0');
  const source = fs.readFileSync(path.resolve(__dirname, '../../Database/solar_crm_master_template.sql'), 'utf8');
  for (const sql of source.match(/CREATE TABLE[^;]+;/gi) || []) await admin.query(sql.replaceAll('utf8mb4_0900_ai_ci', 'utf8mb4_unicode_ci'));
  await admin.query('SET FOREIGN_KEY_CHECKS=1');
  db = mysql.createPool({ ...config, database: name, connectionLimit: 8 });
  require.cache[require.resolve('../../config/db')] = { exports: { db } };
  const sync = require('../../services/subsidySync');
  await sync.prepare(db);
  await require('../../models/loanModel').ensureLoanTables(db);
  async function seed(table, data) {
    const [cols] = await db.query('SHOW COLUMNS FROM ' + table);
    data = Object.fromEntries(Object.entries(data).filter(([key]) => cols.some(c => c.Field === key)));
    for (const c of cols) if (c.Null === 'NO' && c.Default === null && !/auto_increment|GENERATED/i.test(c.Extra) && !(c.Field in data))
      data[c.Field] = c.Type.startsWith('enum(') ? c.Type.match(/'([^']+)'/)[1] : /date|timestamp/.test(c.Type) ? '2026-12-20' : /int|decimal|float|double/.test(c.Type) ? 0 : /json/.test(c.Type) ? '{}' : ('QA-' + data.id + '-' + c.Field).slice(0, Number(c.Type.match(/\((\d+)\)/)?.[1] || 80));
    await db.query('INSERT INTO ' + table + ' SET ?', [data]);
  }
  await seed('roles', { id: 1, role_name: 'Super Admin' });
  await seed('users', { id: 1, role_id: 1, full_name: 'QA Admin', email: 'qa@example.invalid', is_deleted: 0, status: 'Active' });
  for (let id = 1; id <= 12; id++) await seed('projects', { id, project_number: 'QA-H-' + id, customer_name: 'QA Handover', customer_phone: '9000000000', stage: 'Handover', total_cost: 0, amount_received: 0, subsidy_applicable: id === 1 ? 1 : 0, is_deleted: 0 });
  async function call(method, id, body = {}) {
    let status = 200, data;
    await require('../../controllers/handoverController')[method]({ db, params: { id }, body, user: { id: 1, role_id: 1 } }, { status(n) { status = n; return this; }, json(v) { data = v; return this; } });
    return { status, data };
  }
  const complete = { handover_date: '2026-12-20', handover_manager: 'QA Custom Person', training_completed: 'Completed', app_demo_completed: 'Completed', handover_status: 'Completed', customer_signature: 0 };
  for (const id of [1, 2]) {
    const result = await call('create', id, complete);
    check(result.status === 201, JSON.stringify(result));
    check(result.data.handover.handover_status === 'Completed' && result.data.handover.customer_signature === 0, 'actual completed record without sign-off');
    const [[p]] = await db.query('SELECT stage FROM projects WHERE id=?', [id]);
    check(p.stage === (id === 1 ? 'Subsidy Applied' : 'Warranty Period'), 'single handover advances to next applicable stage');
  }
  for (const [id, training, demo, cost, paid] of [[3, 'Partial', 'Completed', 0, 0], [4, 'Completed', 'Pending', 0, 0], [5, 'Completed', 'Completed', 180000, 0], [6, 'Pending', 'Partial', 180000, 0]]) {
    await db.query('UPDATE projects SET total_cost=?,amount_received=? WHERE id=?', [cost, paid, id]);
    const result = await call('create', id, { ...complete, training_completed: training, app_demo_completed: demo, contract_value: 0, amount_paid: 999999, balance_due: 0 });
    check(result.status === 422, 'invalid completion refused despite spoofed browser payment');
    check(result.data.message.startsWith('Still pending: ') && !result.data.message.includes('Still pending: .'), 'nonempty actual reason');
    check(result.data.message.includes('plant training') === (training !== 'Completed'), 'correct training reason');
    check(result.data.message.includes('app demo') === (demo !== 'Completed'), 'correct demo reason');
    check(result.data.message.includes('payment of Rs. 1,80,000') === (cost > paid), 'correct payment reason');
    check((await db.query('SELECT COUNT(*) n FROM project_handover WHERE project_id=?', [id]))[0][0].n === 0, 'rejected write rolled back');
  }
  await db.query('UPDATE projects SET total_cost=1000,amount_received=700 WHERE id=7');
  await seed('solar_loans', { id: 1, project_id: 7, lead_id: null, bank_name: 'QA Bank', loan_stage: 'Disbursed', disbursed_amount: 500, loan_synced_to_project: 1 });
  await seed('solar_loans', { id: 2, project_id: 7, lead_id: null, bank_name: 'QA Bank', loan_stage: 'Disbursed', disbursed_amount: 300, loan_synced_to_project: 0 });
  const loan = await call('create', 7, complete);
  check(loan.status === 201, JSON.stringify(loan));
  check(loan.data.financials.total_received === 1000 && loan.data.financials.customer_payments === 200 && loan.data.financials.loan_disbursed === 800, 'synced and unsynced loans counted once');
  const loaded = await call('get', 7);
  check(JSON.stringify(loaded.data.financials) === JSON.stringify(loan.data.financials), 'GET/payment card uses same authoritative totals as save');
  check(Number(loaded.data.handover.balance_due) === 0 && Number(loaded.data.handover.amount_paid) === 1000, 'canonical financial snapshot persisted');
  await db.query("UPDATE projects SET stage='Handover Done' WHERE id IN (8,9)");
  await db.query("INSERT INTO project_handover(project_id,handover_status,remarks,handover_date) VALUES (8,'Pending','Preserved evidence','2026-12-01')");
  await db.query("INSERT INTO project_stage_logs(project_id,from_stage,to_stage,notes) VALUES (8,'Handover','Handover Done','Historical')");
  const history = (await db.query('SELECT * FROM project_stage_logs WHERE project_id=8'))[0];
  const migration = require('../../services/handoverLegacyStages');
  check((await migration.normalize(db)).projects === 2, 'legacy projects migrated');
  check((await migration.normalize(db)).projects === 0, 'migration idempotent');
  assert.deepEqual((await db.query('SELECT * FROM project_stage_logs WHERE project_id=8'))[0], history); checks++;
  const [[legacy]] = await db.query('SELECT p.stage,h.handover_status,h.remarks,h.training_completed FROM projects p JOIN project_handover h ON h.project_id=p.id WHERE p.id=8');
  check(legacy.stage === 'Handover' && legacy.handover_status === 'Completed' && legacy.remarks === 'Preserved evidence' && legacy.training_completed === null, 'legacy evidence and single stage preserved without invented training');
  const legacyEdit = await call('update', 9, complete);
  check(legacyEdit.status === 200 && legacyEdit.data.handover.handover_status === 'Completed', 'legacy completed record with no historical date can record its actual handover details');
  const lockedDate = await call('update', 8, { ...complete, handover_date: '2026-12-20' });
  check(lockedDate.status === 409, 'an existing historical completed handover date remains locked');
  console.log('PASS', checks, 'actual handover completion, payment, stage and migration checks');
})().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(async () => {
  if (db) await db.end();
  if (admin) { await admin.query('DROP DATABASE IF EXISTS ' + name); await admin.end(); }
});
