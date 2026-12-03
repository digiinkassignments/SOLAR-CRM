const rules = require('./subsidyRules');
function contextKey(q) { return q.project_id ? `project:${q.project_id}` : q.lead_id ? `lead:${q.lead_id}` : q.customer_id ? `customer:${q.customer_id}` : `quotation:${q.id}`; }
async function sync(db) {
  await require('./subsidySyncSchema').ensure(db);
  const c = await db.getConnection(); let locked = false;
  try {
    const [[lock]] = await c.query("SELECT GET_LOCK(CONCAT('sq:',LEFT(SHA2(DATABASE(),256),40)),10) AS acquired");
    if (!lock?.acquired) throw rules.invalid('Subsidy quotation sync is busy. Please retry.',503);
    locked = true;
    await c.beginTransaction();
    const [quotes] = await c.query(`SELECT q.id,q.lead_id,q.customer_id,q.subsidy_amount,q.system_capacity_kw,
      (SELECT MIN(p.id) FROM projects p WHERE p.is_deleted=0 AND
        ((q.lead_id IS NOT NULL AND p.lead_id=q.lead_id) OR
         (q.lead_id IS NULL AND q.customer_id IS NOT NULL AND p.customer_id=q.customer_id)) HAVING COUNT(*)=1) AS project_id
      FROM quotations q WHERE q.status='Accepted' AND q.subsidy_amount>0 ORDER BY q.id DESC`);
    const seen = new Set(); let created = 0, linked = 0;
    for (const q of quotes) {
      const key = contextKey(q); if (seen.has(key)) continue; seen.add(key);
      const [rows] = await c.query(`SELECT * FROM subsidy_applications WHERE quotation_id=?
        OR (project_id=? AND project_id IS NOT NULL) OR (lead_id=? AND lead_id IS NOT NULL)
        OR (customer_id=? AND customer_id IS NOT NULL AND project_id IS NULL AND lead_id IS NULL)
        ORDER BY (project_id IS NOT NULL) DESC,id LIMIT 2 FOR UPDATE`,[q.id,q.project_id,q.lead_id,q.customer_id]);
      if (rows.length > 1) {
        // Never merge two live applications or discard portal/credit history automatically.
        await c.query(`INSERT INTO subsidy_sync_logs(tracker_id,project_id,status,error_code)
          SELECT ?,?,'failed','QUOTATION_LINK_AMBIGUOUS' WHERE NOT EXISTS
          (SELECT 1 FROM subsidy_sync_logs WHERE tracker_id=? AND error_code='QUOTATION_LINK_AMBIGUOUS' AND created_at>=CURRENT_DATE())`,[rows[0].id,q.project_id,rows[0].id]);
        continue;
      }
      if (rows.length) {
        const old = rows[0];
        // Only the untouched expected amount from a pending quotation follows quote revisions.
        const untouched = !old.quotation_id && old.portal_status === 'registered' && !old.consumer_number && !old.application_number && !old.submission_date && !Number(old.amount_received);
        const amount = (old.portal_status === 'registration_pending' || untouched) &&
          (old.quotation_subsidy_snapshot == null || Number(old.expected_subsidy) === Number(old.quotation_subsidy_snapshot))
          ? q.subsidy_amount : old.expected_subsidy;
        await c.query(`UPDATE subsidy_applications SET quotation_id=?,customer_id=COALESCE(customer_id,?),
          project_id=COALESCE(project_id,?),expected_subsidy=?,quotation_subsidy_snapshot=?,
          portal_status=IF(?,'registration_pending',portal_status),last_completed_stage=IF(?,'registration_pending',last_completed_stage) WHERE id=?`,
          [q.id,q.customer_id,q.project_id,amount,q.subsidy_amount,untouched?1:0,untouched?1:0,old.id]);
        if (!old.project_id && q.project_id) linked++;
      } else {
        const [inserted] = await c.query(`INSERT INTO subsidy_applications(quotation_id,customer_id,lead_id,project_id,consumer_number,
          portal_status,last_completed_stage,expected_subsidy,subsidy_amount,quotation_subsidy_snapshot,amount_received,sla_expected_days,is_dcr_compliant,discom_name)
          VALUES (?,?,?,?,'','registration_pending','registration_pending',?,?,?,0,2,NULL,NULL)`,
          [q.id,q.customer_id,q.lead_id,q.project_id,q.subsidy_amount,q.subsidy_amount,q.subsidy_amount]);
        await c.query("INSERT INTO subsidy_sync_logs(tracker_id,project_id,status,error_code) VALUES (?,?,'quotation_synced','ACCEPTED_QUOTATION')",[inserted.insertId,q.project_id]);
        created++;
      }
    }
    await c.commit(); return {created,linked};
  } catch(e) { await c.rollback(); throw e; }
  finally { if (locked) await c.query("SELECT RELEASE_LOCK(CONCAT('sq:',LEFT(SHA2(DATABASE(),256),40)))").catch(()=>{}); c.release(); }
}
async function details(db,id) {
  const [[application]] = await db.query(`SELECT s.*,q.quotation_number,
    COALESCE(p.customer_name,q.customer_name,l.customer_name) AS customer_name,
    COALESCE(p.customer_phone,q.customer_phone,l.mobile_number) AS mobile_number,
    COALESCE(q.customer_email,l.email) AS email,COALESCE(p.city,q.city,l.city) AS city,
    COALESCE(p.state,q.state,l.state) AS state,q.customer_address AS address,
    p.project_number,p.stage AS project_stage,COALESCE(p.system_capacity_kw,q.system_capacity_kw,l.required_kw) AS system_capacity_kw
    FROM subsidy_applications s LEFT JOIN quotations q ON q.id=s.quotation_id
    LEFT JOIN projects p ON p.id=s.project_id AND p.is_deleted=0 LEFT JOIN leads l ON l.id=s.lead_id WHERE s.id=?`,[id]);
  if (!application) throw rules.invalid('Subsidy application not found.',404);
  const [documents] = await db.query(`SELECT * FROM customer_documents WHERE subsidy_id=? OR
    (lead_id=? AND lead_id IS NOT NULL) OR (project_id=? AND project_id IS NOT NULL) ORDER BY id DESC`,[id,application.lead_id,application.project_id]);
  const [rejections] = await db.query('SELECT * FROM subsidy_rejection_logs WHERE subsidy_id=? ORDER BY id DESC',[id]);
  const [logs] = await db.query(`SELECT id,'Subsidy Tracker updated' AS action_type,to_stage AS new_value,created_at FROM subsidy_sync_logs WHERE tracker_id=? ORDER BY id DESC LIMIT 30`,[id]);
  return {application,documents,rejections,logs};
}
let running=false;
async function run() { if(running)return;running=true;try{const {masterDb}=require('../config/masterDb'),{getClientPool}=require('../config/clientDb');const [clients]=await masterDb.query("SELECT db_name FROM clients WHERE status='Active'");for(const client of clients)try{const db=getClientPool(client.db_name);await require('./subsidySync').prepare(db);await sync(db);}catch(e){console.error('Quotation subsidy sync deferred:',e.code||e.name);}}finally{running=false;} }
function start(){require('node-cron').schedule('* * * * *',run,{timezone:'UTC'});}
module.exports={sync,details,contextKey,start};
