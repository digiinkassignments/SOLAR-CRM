const cron=require('node-cron');
const mail=require('./greetingMail');
const workflow=require('./salesWorkflow');
const ready=new WeakMap();
async function ensure(db){if(!ready.has(db))ready.set(db,db.query(`CREATE TABLE IF NOT EXISTS crm_greeting_deliveries (dedupe_key VARCHAR(191) PRIMARY KEY,lead_id BIGINT NOT NULL,kind VARCHAR(20) NOT NULL,status VARCHAR(20) NOT NULL,attempts INT NOT NULL DEFAULT 1,last_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,sent_at DATETIME NULL,message_id VARCHAR(255) NULL,last_error VARCHAR(80) NULL) ENGINE=InnoDB`).catch(e=>{ready.delete(db);throw e;}));await ready.get(db);}
async function processTenant(db,now=new Date(),sender=mail.send){
 if(sender===mail.send&&!(await mail.configured(db)))return {sent:0,skipped:'mail_not_configured'};
 const settings=await workflow.preferences(db),clock=workflow.localClock(settings.timezone||'Asia/Kolkata',now);
 if(clock.time<'09:00'||clock.time>='20:00')return {sent:0};
 await ensure(db);
 const [leads]=await db.query("SELECT id,customer_name,email FROM leads WHERE is_deleted=0 AND email IS NOT NULL AND email<>'' AND DATE_FORMAT(dob,'%m-%d')=?",[clock.date.slice(5)]);
 let sent=0;
 for(const lead of leads){
  const key=`birthday:${clock.date}:${lead.id}`;
  const [claim]=await db.query("INSERT IGNORE INTO crm_greeting_deliveries (dedupe_key,lead_id,kind,status) VALUES (?,?,'birthday','sending')",[key,lead.id]);
  if(!claim.affectedRows){const [retry]=await db.query("UPDATE crm_greeting_deliveries SET status='sending',attempts=attempts+1,last_attempt_at=NOW() WHERE dedupe_key=? AND status='failed' AND attempts<3 AND last_attempt_at<DATE_SUB(NOW(),INTERVAL 1 HOUR)",[key]);if(!retry.affectedRows)continue;}
  let result;
  try{result=await sender({db,lead,type:'birthday'});}
  catch(error){const ambiguous=['ETIMEDOUT','ECONNRESET','ESOCKET','SMTP_DELIVERY_UNCERTAIN'].includes(error.code);await db.query("UPDATE crm_greeting_deliveries SET status=?,last_error=? WHERE dedupe_key=?",[ambiguous?'uncertain':'failed',String(error.code||'MAIL_DELIVERY_FAILED').slice(0,80),key]);console.error('Birthday email failed:',error.code||'MAIL_DELIVERY_FAILED');continue;}
  // An accepted email must never be resent just because the bookkeeping write failed.
  await db.query("UPDATE crm_greeting_deliveries SET status='sent',sent_at=NOW(),message_id=?,last_error=NULL WHERE dedupe_key=?",[result.messageId||null,key]);sent++;
  await db.query("INSERT INTO lead_activity_logs (lead_id,action_type,remark,performed_by) VALUES (?,'Birthday Email Sent',?,NULL)",[lead.id,'Birthday greeting email sent automatically with the default card.']).catch(error=>console.error('Birthday history deferred:',error.code||error.name));

 }
 return {sent};
}
let running=false;
async function run(){if(running)return;running=true;try{const {masterDb}=require('../config/masterDb'),{getClientPool}=require('../config/clientDb');const [clients]=await masterDb.query("SELECT db_name FROM clients WHERE status='Active'");for(const client of clients){try{await processTenant(getClientPool(client.db_name));}catch(error){console.error('Birthday scheduler deferred:',error.code||error.name);}}}finally{running=false;}}
function start(){cron.schedule('*/15 * * * *',run,{timezone:'UTC'});console.log('Birthday email scheduler started (09:00 company time, every 15 minutes for catch-up).');}
module.exports={start,ensure,processTenant};
