// Run from the backend directory. Reports contain IDs/statuses only, no names
// or phone numbers. --apply requires an existing dry-run report and verifies
// the current lead state again inside a transaction before each update.
require('dotenv').config();
const fs = require('node:fs/promises');
const path = require('node:path');
const mysql = require('mysql2/promise');
const state = require('../services/leadStateSummary');

async function reconcile(db, reportPath, apply = false) {
  await require('../services/leadActivityTimeline').ensure(db);
  if (apply) {
    const report = JSON.parse(await fs.readFile(reportPath, 'utf8'));
    const results = [];
    for (const item of report.changes) {
      const c = await db.getConnection();
      try {
        await c.beginTransaction();
        const [[lead]] = await c.query('SELECT * FROM leads WHERE id=? AND is_deleted=0 FOR UPDATE', [item.id]);
        if (!lead || lead.status !== item.from) { results.push({ id: item.id, result: 'skipped_changed' }); await c.rollback(); continue; }
        const current = (await state.load(c, [lead])).get(Number(lead.id));
        if (current.status !== item.to || current.unmapped_reason) { results.push({ id: item.id, result: 'skipped_changed_evidence' }); await c.rollback(); continue; }
        await c.query('UPDATE leads SET status=? WHERE id=? AND status=?', [item.to, item.id, item.from]);
        await c.query("INSERT INTO lead_activity_logs(lead_id,action_type,old_value,new_value,remark) VALUES (?,'Status Reconciled',?,?,?)", [item.id, item.from, item.to, `Phase 1 reconciliation from ${current.status_source}. Original status retained in this audit entry.`]);
        await c.commit(); results.push({ id: item.id, result: 'updated' });
      } catch (e) { await c.rollback(); throw e; }
      finally { c.release(); }
    }
    await fs.writeFile(`${reportPath}.applied.json`, JSON.stringify({ applied_at: new Date().toISOString(), results }, null, 2));
    return { updated: results.filter(r => r.result === 'updated').length, skipped: results.filter(r => r.result !== 'updated').length };
  }
  const changes = [], unmapped = [];
  let cursor = 0, inspected = 0;
  while (true) {
    const [leads] = await db.query('SELECT * FROM leads WHERE is_deleted=0 AND id>? ORDER BY id LIMIT 100', [cursor]);
    if (!leads.length) break;
    const summaries = await state.load(db, leads);
    for (const lead of leads) {
      const summary = summaries.get(Number(lead.id)); inspected++;
      if (summary.unmapped_reason) unmapped.push({ id: lead.id, status: lead.status, reason: summary.unmapped_reason });
      else if (lead.status !== summary.status) changes.push({ id: lead.id, from: lead.status, to: summary.status, source: summary.status_source });
    }
    cursor = leads[leads.length - 1].id;
  }
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(reportPath, JSON.stringify({ generated_at: new Date().toISOString(), inspected, changes, unmapped }, null, 2));
  return { inspected, changes: changes.length, unmapped: unmapped.length };
}

async function main() {
  const reportDir = process.env.LEAD_STATE_REPORT_DIR;
  if (!reportDir) throw new Error('Set LEAD_STATE_REPORT_DIR to a private backup directory.');
  const master = mysql.createPool({ host: process.env.MASTER_DB_HOST || process.env.DB_HOST, user: process.env.MASTER_DB_USER || process.env.DB_USER, password: process.env.MASTER_DB_PASSWORD || process.env.DB_PASSWORD, database: 'db_digiink_master' });
  try {
    const [clients] = await master.query("SELECT db_name FROM clients WHERE status <> 'Deleted' AND db_name IS NOT NULL");
    const names = [...new Set(clients.map(client => client.db_name))];
    for (const name of names) {
      if (!/^[a-zA-Z0-9_]+$/.test(name)) throw new Error('Invalid tenant database name');
      const db = mysql.createPool({ host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: name });
      try { console.log(name, JSON.stringify(await reconcile(db, path.join(reportDir, `${name}.json`), process.argv.includes('--apply')))); }
      finally { await db.end(); }
    }
  } finally { await master.end(); }
}
if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { reconcile };
