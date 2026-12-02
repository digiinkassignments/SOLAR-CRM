require('dotenv').config({quiet:true});
const fs=require('node:fs'),path=require('node:path');
const {masterDb}=require('../config/masterDb'),{getClientPool}=require('../config/clientDb');
const apply=process.argv.includes('--apply');
(async()=>{
 const [[tenant]]=await masterDb.query('SELECT id,db_name FROM clients WHERE subdomain=?',['digiinksolutions']);if(!tenant)throw Error('Tenant not found');
 const db=getClientPool(tenant.db_name);await require('../services/leadActivityTimeline').ensure(db);
 const c=await db.getConnection();try{await c.beginTransaction();
 const [storedRows]=await c.query('SELECT * FROM lead_activity_logs ORDER BY id'+(apply?' FOR UPDATE':''));
 const rows=[];for(const row of storedRows)rows.push(await require('../services/leadActivityLinks').resolve(c,row));
 const [followups]=await c.query('SELECT * FROM lead_followups');
 const [surveys]=await c.query('SELECT id,lead_id,completed_at FROM site_surveys');
 const {changes,report}=require('../services/activityV2Cleanup').plan(rows,followups,surveys);
 let backup;
 if(apply&&changes.length){const dir='/var/backups/solar-crm/activity-v2-data';fs.mkdirSync(dir,{recursive:true,mode:0o700});backup=path.join(dir,'lead-activity-'+Date.now()+'.json');fs.writeFileSync(backup,JSON.stringify({tenant_id:tenant.id,rows:storedRows},null,2),{mode:0o600,flag:'wx'});
 for(const row of changes)await c.query('UPDATE lead_activity_logs SET action_type=?,remark=?,old_value=?,metadata=?,occurred_at=?,sequence_id=?,related_type=?,related_id=?,is_deleted=?,editable_until=NULL WHERE id=?',[row.action_type,row.remark,row.old_value,JSON.stringify(row.metadata),row.occurred_at,row.sequence_id,row.related_type||null,row.related_id||null,row.is_deleted||0,row.id]);
 const v2=require('../services/activityV2');let technical=0;
 for(const row of rows.filter(r=>!r.is_deleted&&!v2.businessTypes.includes(r.action_type))){await c.query('INSERT IGNORE INTO crm_lead_activity_audit (lead_id,event_type,actor_id,payload,original_activity_id,created_at) VALUES (?,?,?,?,?,?)',[row.lead_id,row.action_type,row.performed_by,JSON.stringify({text:row.remark,metadata:row.metadata}),row.id,row.created_at]);await c.query('UPDATE lead_activity_logs SET is_deleted=1,editable_until=NULL WHERE id=?',[row.id]);technical++;}report.technical_events_archived=technical;
 }
 if(apply)await c.commit();else await c.rollback();
 const [types]=await db.query('SELECT action_type,COUNT(*) AS total FROM lead_activity_logs WHERE is_deleted=0 GROUP BY action_type ORDER BY total DESC');
 console.log(JSON.stringify({mode:apply?'applied':'dry-run',...report,backup,types},null,2));
 }catch(e){await c.rollback();throw e;}finally{c.release();}process.exit(0);
})().catch(e=>{console.error(e.message);process.exit(1)});
