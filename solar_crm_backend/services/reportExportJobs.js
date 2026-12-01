const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const managerScope = require('../utils/managerScope');

const jobs = new Map();
const exportDir = path.join(__dirname, '..', 'uploads', 'report-exports');
const JOB_TABLE = `CREATE TABLE IF NOT EXISTS report_export_jobs (
  id VARCHAR(80) NOT NULL PRIMARY KEY, user_id BIGINT NULL, client_id BIGINT NULL,
  type VARCHAR(40) NOT NULL, status VARCHAR(20) NOT NULL, progress INT NOT NULL DEFAULT 0,
  attempts INT NOT NULL DEFAULT 1, filename VARCHAR(255) NULL, error TEXT NULL,
  created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL,
  KEY idx_report_jobs_user_created (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;
async function ensureTable(db) { await db.query(JOB_TABLE); }
async function persist(db, job) {
  try { await ensureTable(db); await db.query(`INSERT INTO report_export_jobs (id,user_id,client_id,type,status,progress,attempts,filename,error,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status),progress=VALUES(progress),attempts=VALUES(attempts),filename=VALUES(filename),error=VALUES(error),updated_at=VALUES(updated_at)`, [job.id, job.user_id, job.client_id, job.type, job.status, job.progress, job.attempts, job.filename || null, job.error || null, new Date(job.created_at), new Date(job.updated_at)]); } catch (e) { console.error('Report export job persistence error:', e.message); }
}

async function queryPack(db, type) {
  const ranges = { executive: ['leads', 'projects', 'invoices'], sales: ['leads'], projects: ['projects'], financial: ['invoices'], field: ['projects'], subsidy: ['projects'], amc: ['projects'], inventory: ['stock_items'] };
  const resources = ranges[type] || ranges.executive;
  const sections = {};
  for (const resource of resources) {
    if (resource === 'leads') {
      const [rows] = await db.query(`SELECT l.id,l.lead_code,l.customer_name,l.mobile_number,l.status,l.lead_source,l.required_kw,l.quotation_amount,l.created_at FROM leads l WHERE l.is_deleted=0 AND COALESCE(l.is_test,0)=0${managerScope.lead(db,'l')} ORDER BY l.created_at DESC LIMIT 5000`);
      sections.leads = rows;
    } else if (resource === 'projects') {
      const [rows] = await db.query(`SELECT p.id,p.project_number,p.customer_name,p.stage,p.system_capacity_kw,p.assigned_to,p.created_at,p.updated_at FROM projects p WHERE p.is_deleted=0 AND COALESCE(p.is_test,0)=0${managerScope.linked(db,'p.lead_id')} ORDER BY p.created_at DESC LIMIT 5000`);
      sections.projects = rows;
    } else if (resource === 'invoices') {
      sections.invoices = await require('./billingTaxReports').invoicePack(db,5000);
    } else if (resource === 'stock_items') {
      const [rows] = await db.query(`SELECT id,item_code,name,current_stock,unit_price,created_at FROM stock_items WHERE COALESCE(is_deleted,0)=0 ORDER BY created_at DESC LIMIT 5000`);
      sections.inventory = rows;
    }
  }
  return sections;
}

async function run(job, db) {
  try {
    job.status = 'running'; job.progress = 10; job.updated_at = new Date().toISOString(); await persist(db, job);
    const sections = await queryPack(db, job.type); job.progress = 65; job.updated_at = new Date().toISOString(); await persist(db, job);
    await fs.mkdir(exportDir, { recursive: true });
    const filename = `${job.id}.json`;
    await fs.writeFile(path.join(exportDir, filename), JSON.stringify({ pack: job.type, generated_at: new Date().toISOString(), sections }), 'utf8');
    job.progress = 100; job.status = 'completed'; job.filename = filename; job.updated_at = new Date().toISOString(); await persist(db, job);
  } catch (error) { job.status = 'failed'; job.error = error.message; job.updated_at = new Date().toISOString(); await persist(db, job); }
}

function create(db, user, type = 'executive') {
  const id = crypto.randomUUID();
  const job = { id, type: String(type).toLowerCase(), user_id: user?.id || null, client_id: user?.client_id || null, status: 'queued', progress: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), attempts: 1 };
  jobs.set(id, job); persist(db, job); setImmediate(() => run(job, db)); return job;
}
function get(id, user) { const job = jobs.get(id); if (!job || (job.user_id && Number(job.user_id) !== Number(user?.id))) return null; return job; }
async function list(db, user) { await ensureTable(db); const [rows] = await db.query('SELECT * FROM report_export_jobs WHERE user_id=? ORDER BY created_at DESC LIMIT 100', [user?.id]); return rows; }
async function workerTick(db) {
  try {
    await ensureTable(db);
    const [rows] = await db.query("SELECT * FROM report_export_jobs WHERE status='queued' ORDER BY created_at ASC LIMIT 2");
    for (const row of rows) {
      if (jobs.has(row.id) && ['running', 'completed'].includes(jobs.get(row.id).status)) continue;
      const job = { ...row, created_at: new Date(row.created_at).toISOString(), updated_at: new Date(row.updated_at).toISOString() };
      jobs.set(job.id, job); setImmediate(() => run(job, db));
    }
  } catch (e) { console.error('Report export worker error:', e.message); }
}
function startWorker(db) { if (!db || global.__solarReportExportWorker) return; global.__solarReportExportWorker = setInterval(() => workerTick(db), 15000); workerTick(db); }
function retry(id, db, user) { const old = get(id, user); if (!old || old.status !== 'failed') return null; old.status = 'queued'; old.progress = 0; old.error = null; old.attempts += 1; persist(db, old); setImmediate(() => run(old, db)); return old; }
module.exports = { create, get, list, retry, exportDir, ensureTable, startWorker };
