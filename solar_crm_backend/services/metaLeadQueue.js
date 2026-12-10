const ads = require('./metaLeadAds');
const ready = new WeakMap();
async function ensure(db) {
  if (!ready.has(db)) ready.set(db, db.query(`CREATE TABLE IF NOT EXISTS crm_meta_lead_jobs (
 leadgen_id VARCHAR(30) PRIMARY KEY,page_id VARCHAR(30) NOT NULL,form_id VARCHAR(30) NOT NULL,
 ad_id VARCHAR(30) NULL,status VARCHAR(24) NOT NULL DEFAULT 'queued',attempts INT NOT NULL DEFAULT 0,
 next_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,lease_until DATETIME NULL,
 lead_id INT NULL,last_error VARCHAR(500) NULL,received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 INDEX meta_jobs_due(status,next_attempt_at),INDEX meta_jobs_recent(received_at)
 ) ENGINE=InnoDB`).catch(e => {
    ready.delete(db);
    throw e;
  }));
  return ready.get(db);
}
async function enqueue(req, row, pageId, value) {
  const id = String(value?.leadgen_id || ''),
    formId = String(value?.form_id || '');
  if (!ads.numeric(id) || !ads.numeric(formId) || !ads.allows(row, pageId, formId)) return false;
  await ensure(req.db);
  await req.db.query('INSERT IGNORE INTO crm_meta_lead_jobs(leadgen_id,page_id,form_id,ad_id) VALUES (?,?,?,?)', [id, String(pageId), formId, ads.numeric(value.ad_id) ? String(value.ad_id) : null]);
  return true;
}
async function drainTenant(db, tenantId, limit = 10) {
  const row = await ads.load(db, tenantId);
  if (!row?.enabled || row.config.lead_ads?.version !== 1) return 0;
  await ensure(db);
  const [jobs] = await db.query("SELECT leadgen_id FROM crm_meta_lead_jobs WHERE (status='queued' AND next_attempt_at<=NOW()) OR (status='processing' AND lease_until<NOW()) ORDER BY received_at LIMIT ?", [limit]);
  for (const candidate of jobs) {
    // Conditional lease is shared by immediate workers, retries and cron processes.
    const [claim] = await db.query("UPDATE crm_meta_lead_jobs SET status='processing',attempts=attempts+1,lease_until=DATE_ADD(NOW(),INTERVAL 3 MINUTE) WHERE leadgen_id=? AND ((status='queued' AND next_attempt_at<=NOW()) OR (status='processing' AND lease_until<NOW()))", [candidate.leadgen_id]);
    if (!claim.affectedRows) continue;
    const [[job]] = await db.query('SELECT * FROM crm_meta_lead_jobs WHERE leadgen_id=?', [candidate.leadgen_id]);
    try {
      const current = await ads.load(db, tenantId);
      if (!current?.enabled) {
        await db.query("UPDATE crm_meta_lead_jobs SET status='queued',lease_until=NULL WHERE leadgen_id=?", [job.leadgen_id]);
        break;
      }
      if (!ads.allows(current, job.page_id, job.form_id)) {
        await db.query("UPDATE crm_meta_lead_jobs SET status='skipped',last_error='Page or form is no longer selected.',lease_until=NULL WHERE leadgen_id=?", [job.leadgen_id]);
        continue;
      }
      const lead = await ads.graph(current, job.leadgen_id, {
        fields: 'id,created_time,field_data'
      }, 'GET', ads.pageToken(current, job.page_id));
      if (String(lead.id) !== job.leadgen_id) throw Object.assign(Error('Meta returned an unexpected lead. Retry or contact support.'), {
        status: 502
      });
      const settings = ads.settings(current),
        form = settings.forms[job.form_id];
      let remark = `Meta Ads | Page: ${job.page_id} | Form: ${form?.name || job.form_id} (${job.form_id}) | Meta lead: ${job.leadgen_id}${job.ad_id ? ' | Ad: ' + job.ad_id : ''}`;
      if (settings.include_answers) remark += '\n' + (lead.field_data || []).slice(0, 30).map(f => `${String(f.name || '').slice(0, 150)}: ${String(f.values?.[0] || '').slice(0, 500)}`).join('\n');
      const result = await require('./metaLeadIntake').receive({
        db,
        clientInfo: {
          id: tenantId
        }
      }, job.leadgen_id, lead, remark.slice(0, 6000), {
        mapFields: payload => ads.mapLead(payload, settings, job.form_id)
      });
      const [[event]] = await db.query("SELECT status,lead_id,detail FROM crm_integration_events WHERE provider='meta_ads' AND external_id=?", [job.leadgen_id]);
      const status = event?.status || result.status || (result.linked ? 'linked_existing' : 'imported');
      await db.query('UPDATE crm_meta_lead_jobs SET status=?,lead_id=?,last_error=?,lease_until=NULL WHERE leadgen_id=?', [status, event?.lead_id || result.id || null, ['rejected', 'test_ignored'].includes(status) ? event?.detail || 'Review form mapping.' : null, job.leadgen_id]);
      await db.query("UPDATE crm_integrations SET last_event_at=NOW() WHERE provider='meta_ads'");
    } catch (error) {
      const terminal = job.attempts >= 6;
      const delay = Math.min(60, 2 ** Math.max(0, job.attempts - 1));
      const message = error.status ? error.message : 'Lead could not be imported. Automatic retry will continue; contact support if it persists.';
      await db.query('UPDATE crm_meta_lead_jobs SET status=?,last_error=?,lease_until=NULL,next_attempt_at=DATE_ADD(NOW(),INTERVAL ? MINUTE) WHERE leadgen_id=?', [terminal ? 'failed' : 'queued', String(message).slice(0, 500), delay, job.leadgen_id]);
    }
  }
  return jobs.length;
}
const inFlight = new WeakSet();
async function processTenant(db, tenantId, limit = 10) {
  if (inFlight.has(db)) return;
  inFlight.add(db);
  let count = 0;
  try {
    count = await drainTenant(db, tenantId, limit);
  } finally {
    inFlight.delete(db);
  }
  if (count >= limit) kick(db, tenantId);
}
async function retry(db, id) {
  if (!ads.numeric(id)) throw Object.assign(Error('Invalid Meta lead ID.'), {
    status: 400
  });
  await ensure(db);
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [[job]] = await c.query('SELECT * FROM crm_meta_lead_jobs WHERE leadgen_id=? FOR UPDATE', [id]);
    if (!job || !['failed', 'rejected', 'skipped'].includes(job.status)) throw Object.assign(Error('Only failed, rejected or skipped leads can be retried.'), {
      status: 409
    });
    await c.query("DELETE FROM crm_integration_events WHERE provider='meta_ads' AND external_id=? AND status='rejected'", [id]);
    await c.query("UPDATE crm_meta_lead_jobs SET status='queued',attempts=0,last_error=NULL,lease_until=NULL,next_attempt_at=NOW() WHERE leadgen_id=?", [id]);
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
async function workspace(db, tenantId, query = {}) {
  await ensure(db);
  const row = await ads.load(db, tenantId),
    page = Math.max(1, Math.min(100000, parseInt(query.page, 10) || 1));
  const [jobs] = await db.query('SELECT leadgen_id,page_id,form_id,ad_id,status,attempts,lead_id,last_error,received_at,updated_at,next_attempt_at FROM crm_meta_lead_jobs ORDER BY received_at DESC,leadgen_id DESC LIMIT 20 OFFSET ?', [(page - 1) * 20]);
  const [[count]] = await db.query('SELECT COUNT(*) AS total FROM crm_meta_lead_jobs');
  const [stats] = await db.query('SELECT status,COUNT(*) AS total FROM crm_meta_lead_jobs GROUP BY status');
  const [events] = await db.query("SELECT id,external_id,status,lead_id,detail,created_at FROM crm_integration_events WHERE provider='meta_ads' ORDER BY id DESC LIMIT 10");
  return {
    ...ads.publicConnection(row),
    jobs,
    events,
    stats: Object.fromEntries(stats.map(s => [s.status, Number(s.total)])),
    page,
    total: Number(count.total),
    targets: ads.targets
  };
}
let running = false;
async function run() {
  if (running) return;
  running = true;
  try {
    const {
      masterDb
    } = require('../config/masterDb');
    const [clients] = await masterDb.query("SELECT id,db_name FROM clients WHERE status='Active'");
    for (const client of clients) {
      if (!/^\w+$/.test(client.db_name || '')) continue;
      try {
        const db = require('../config/clientDb').getClientPool(client.db_name);
        const [[table]] = await db.query("SELECT COUNT(*) AS total FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='crm_integrations'");
        if (!table.total) continue;
        await processTenant(db, client.id);
      } catch (error) {
        console.error('Meta lead retry needs attention:', client.id, error.code || 'PROCESSING_FAILED');
      }
    }
  } finally {
    running = false;
  }
}
function start() {
  require('node-cron').schedule('* * * * *', () => run().catch(() => console.error('Meta retry scheduler unavailable.')), {
    timezone: 'Asia/Kolkata'
  });
}
function kick(db, tenantId) {
  setImmediate(() => processTenant(db, tenantId).catch(e => console.error('Meta lead import queued for retry:', e.code || 'PROCESSING_FAILED')));
}
module.exports = {
  ensure,
  enqueue,
  processTenant,
  retry,
  workspace,
  start,
  run,
  kick
};
