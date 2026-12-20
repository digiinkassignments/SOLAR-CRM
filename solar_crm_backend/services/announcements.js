const crypto = require('crypto');
const mail = require('./tenantMail');
const scope = require('../utils/managerScope');
const templates = require('./announcementTemplates');
const ready = new WeakMap();
const fail = (message, status=400) => { throw Object.assign(Error(message), {status}); };
const id = value => { const n=Number(value); if(!Number.isSafeInteger(n)||n<1)fail('Choose a valid record.');return n; };
const kind = value => { if(!['leads','customers'].includes(value))fail('Choose Leads or Customers.');return value; };
const clean = (value,max=150) => String(value||'').trim().slice(0,max);
const email = value => clean(value,254).toLowerCase();
const esc = value => String(value||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const token = () => crypto.randomBytes(32).toString('hex');
async function ensure(db) {
  if(!ready.has(db))ready.set(db,(async()=>{
    for(const sql of [
      `CREATE TABLE IF NOT EXISTS crm_announcement_templates(id BIGINT PRIMARY KEY AUTO_INCREMENT,name VARCHAR(150) NOT NULL,subject VARCHAR(255) NOT NULL,html MEDIUMTEXT NOT NULL,created_by BIGINT NOT NULL,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB`,
      `CREATE TABLE IF NOT EXISTS crm_announcement_groups(id BIGINT PRIMARY KEY AUTO_INCREMENT,kind VARCHAR(20) NOT NULL,name VARCHAR(150) NOT NULL,created_by BIGINT NOT NULL,revision INT NOT NULL DEFAULT 1,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY group_name(kind,name)) ENGINE=InnoDB`,
      `CREATE TABLE IF NOT EXISTS crm_announcement_contacts(id BIGINT PRIMARY KEY AUTO_INCREMENT,group_id BIGINT NOT NULL,name VARCHAR(150) NOT NULL,email VARCHAR(254) NOT NULL,UNIQUE KEY group_email(group_id,email)) ENGINE=InnoDB`,
      `CREATE TABLE IF NOT EXISTS crm_announcement_campaigns(id BIGINT PRIMARY KEY AUTO_INCREMENT,kind VARCHAR(20) NOT NULL,name VARCHAR(150) NOT NULL,subject VARCHAR(255) NOT NULL,html MEDIUMTEXT NOT NULL,selection_json TEXT NOT NULL,created_by BIGINT NOT NULL,role_id INT NOT NULL,status VARCHAR(20) NOT NULL DEFAULT 'draft',request_key VARCHAR(80) NOT NULL,base_url VARCHAR(255) NOT NULL,tracking TINYINT NOT NULL DEFAULT 0,recipient_count INT NOT NULL,skipped_count INT NOT NULL DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,started_at DATETIME NULL,UNIQUE KEY campaign_request(created_by,request_key)) ENGINE=InnoDB`,
      `CREATE TABLE IF NOT EXISTS crm_announcement_recipients(id BIGINT PRIMARY KEY AUTO_INCREMENT,campaign_id BIGINT NOT NULL,name VARCHAR(150) NOT NULL,email VARCHAR(254) NOT NULL,source_type VARCHAR(20) NOT NULL,source_id BIGINT NULL,token CHAR(64) NOT NULL,status VARCHAR(20) NOT NULL DEFAULT 'queued',message_id VARCHAR(255) NULL,error_code VARCHAR(80) NULL,last_attempt_at DATETIME NULL,accepted_at DATETIME NULL,delivered_at DATETIME NULL,opened_at DATETIME NULL,bounced_at DATETIME NULL,UNIQUE KEY campaign_email(campaign_id,email),UNIQUE KEY public_token(token),INDEX send_queue(status,campaign_id)) ENGINE=InnoDB`,
      `CREATE TABLE IF NOT EXISTS crm_announcement_suppressions(email VARCHAR(254) PRIMARY KEY,reason VARCHAR(40) NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB`,
      `CREATE TABLE IF NOT EXISTS crm_announcement_events(event_key CHAR(64) PRIMARY KEY,recipient_id BIGINT NOT NULL,event_type VARCHAR(24) NOT NULL,event_at DATETIME NOT NULL,received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,INDEX event_date(event_at)) ENGINE=InnoDB`,
      `CREATE TABLE IF NOT EXISTS crm_announcement_settings(id TINYINT PRIMARY KEY,per_minute INT NOT NULL DEFAULT 10,sendgrid_public_key TEXT NULL,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB`
    ])await db.query(sql);
    await db.query('INSERT IGNORE INTO crm_announcement_settings(id) VALUES (1)');
  })().catch(e=>{ready.delete(db);throw e;}));
  return ready.get(db);
}
async function actor(db,user) {
  if(![1,2].includes(Number(user?.role_id))||user.portal_role)fail('Announcements are available to company Admins and Managers.',403);
  const [[current]]=await db.query("SELECT id,role_id FROM users WHERE id=? AND is_deleted=0 AND LOWER(status)='active'",[id(user.id)]);
  if(!current||Number(current.role_id)!==Number(user.role_id))fail('Your access changed. Sign in again.',403);
  return current;
}
function content(body) {
  const name=clean(body.name),subject=String(body.subject||'').trim(),html=String(body.html||'');
  if(!name||!subject||subject.length>255||/[\r\n]/.test(subject)||!html.trim()||Buffer.byteLength(html)>300000)fail('Enter a name, subject (up to 255 characters) and HTML (up to 300 KB).');
  // Email HTML is never rendered in the CRM document. The preview is a sandboxed iframe.
  if(/<\s*(script|iframe|object|embed|form|base)\b|\bon\w+\s*=|javascript\s*:/i.test(html))fail('Remove scripts, forms, embedded frames and event handlers from the email HTML.');
  return {name,subject,html};
}
function contacts(rows) {
  if(!Array.isArray(rows)||!rows.length||rows.length>10000)fail('Add between 1 and 10,000 Name / Email rows.');
  const seen=new Set(),valid=[],invalid=[];let duplicates=0;
  rows.forEach((row,i)=>{const e=email(row.email),name=clean(row.name);if(!name||!mail.email(e)){invalid.push({row:i+2,message:'Name and a valid email are required.'});return;}if(seen.has(e)){duplicates++;return;}seen.add(e);valid.push({name,email:e});});
  return {valid,invalid,duplicates};
}
async function saveGroup(db,user,body,groupId) {
  await ensure(db);await actor(db,user);const type=kind(body.kind),name=clean(body.name),parsed=contacts(body.contacts);
  if(!name)fail('Enter a category name.');if(parsed.invalid.length)throw Object.assign(Error('Correct the invalid import rows before saving.'),{status:400,rows:parsed.invalid.slice(0,50)});
  const c=await db.getConnection();try{await c.beginTransaction();let gid;
    if(groupId){gid=id(groupId);const [[g]]=await c.query('SELECT * FROM crm_announcement_groups WHERE id=? FOR UPDATE',[gid]);if(!g||g.kind!==type)fail('Group not found.',404);if(g.revision!==Number(body.revision))fail('This group changed. Reload before saving.',409);await c.query('UPDATE crm_announcement_groups SET name=?,revision=revision+1 WHERE id=?',[name,gid]);await c.query('DELETE FROM crm_announcement_contacts WHERE group_id=?',[gid]);}
    else {const [r]=await c.query('INSERT INTO crm_announcement_groups(kind,name,created_by) VALUES (?,?,?)',[type,name,user.id]);gid=r.insertId;}
    for(let i=0;i<parsed.valid.length;i+=500)await c.query('INSERT INTO crm_announcement_contacts(group_id,name,email) VALUES ?',[parsed.valid.slice(i,i+500).map(r=>[gid,r.name,r.email])]);
    await c.commit();return {id:gid,count:parsed.valid.length,duplicates:parsed.duplicates};
  }catch(e){await c.rollback();if(e.code==='ER_DUP_ENTRY')fail('A group with this name already exists in this section.',409);throw e;}finally{c.release();}
}
async function resolve(db,user,type,selection) {
  kind(type);if(!selection||!['all','mine','groups'].includes(selection.mode))fail('Choose All, My records or saved groups.');
  let rows=[];
  if(selection.mode==='groups') {
    const ids=[...new Set((selection.group_ids||[]).map(id))];if(!ids.length||ids.length>30)fail('Choose between 1 and 30 groups.');
    const [groups]=await db.query('SELECT id FROM crm_announcement_groups WHERE kind=? AND id IN (?)',[type,ids]);if(groups.length!==ids.length)fail('One of these groups is not available.',404);
    [rows]=await db.query("SELECT name,email,'group' AS source_type,group_id AS source_id FROM crm_announcement_contacts WHERE group_id IN (?) ORDER BY id LIMIT 10001",[ids]);
  }else {
    const isLeads=type==='leads',alias=isLeads?'l':'c',table=isLeads?'leads':'customers';
    let where=isLeads?'l.is_deleted=0':"LOWER(COALESCE(c.status,'')) NOT IN ('archived','deleted')";const args=[];
    if(isLeads&&Number(user.role_id)===2)where+=` AND ${scope.leadFor(user.id,'l')}`;
    if(selection.mode==='mine'){where+=` AND ${alias}.assigned_to=?`;args.push(user.id);}
    [rows]=await db.query(`SELECT ${alias}.id AS source_id,${alias}.customer_name AS name,${alias}.email,'${isLeads?'lead':'customer'}' AS source_type FROM ${table} ${alias} WHERE ${where} ORDER BY ${alias}.id LIMIT 10001`,args);
  }
  if(rows.length>10000)fail('This audience is larger than 10,000 records. Use smaller saved groups.');
  const [excluded]=await db.query('SELECT email FROM crm_announcement_suppressions');const suppressed=new Set(excluded.map(r=>email(r.email))),seen=new Set(),recipients=[];let invalid=0,duplicates=0,unsubscribed=0;
  for(const r of rows){r.email=email(r.email);if(!mail.email(r.email)){invalid++;continue;}if(seen.has(r.email)){duplicates++;continue;}seen.add(r.email);if(suppressed.has(r.email)){unsubscribed++;continue;}recipients.push({...r,name:clean(r.name)||'there'});}
  const audience_hash=crypto.createHash('sha256').update(JSON.stringify(recipients.map(r=>[r.email,r.name,r.source_type,r.source_id]).sort((a,b)=>a[0].localeCompare(b[0])))).digest('hex');
  return {recipients,total:rows.length,eligible:recipients.length,invalid,duplicates,unsubscribed,audience_hash};
}
async function previewRecipient(db,user,type,selection={mode:'all'}) {
  kind(type);let sql,args=[];
  const valid=alias=>`CHAR_LENGTH(TRIM(${alias}.email))<=254 AND TRIM(${alias}.email) REGEXP '^[^[:space:]@<>]+@[^[:space:]@<>]+[.][^[:space:]@<>]+$' AND NOT EXISTS(SELECT 1 FROM crm_announcement_suppressions x WHERE x.email=LOWER(TRIM(${alias}.email)))`;
  if(selection.mode==='groups'){const ids=[...new Set((selection.group_ids||[]).map(id))];if(!ids.length||ids.length>30)fail('Choose saved groups to preview their recipients.');const [groups]=await db.query('SELECT id FROM crm_announcement_groups WHERE kind=? AND id IN (?)',[type,ids]);if(groups.length!==ids.length)fail('Group not found.',404);sql=`SELECT c.name,c.email FROM crm_announcement_contacts c WHERE c.group_id IN (?) AND ${valid('c')} ORDER BY c.id LIMIT 1`;args=[ids];}
  else {if(!['all','mine'].includes(selection.mode))fail('Choose an audience.');const leads=type==='leads',alias=leads?'l':'c';let where=leads?'l.is_deleted=0':"LOWER(COALESCE(c.status,'')) NOT IN ('archived','deleted')";if(leads&&Number(user.role_id)===2)where+=` AND ${scope.leadFor(user.id,'l')}`;if(selection.mode==='mine'){where+=` AND ${alias}.assigned_to=?`;args.push(user.id);}sql=`SELECT ${alias}.customer_name name,${alias}.email FROM ${leads?'leads':'customers'} ${alias} WHERE ${where} AND ${valid(alias)} ORDER BY ${alias}.id LIMIT 1`;}
  const [[r]]=await db.query(sql,args);return r?{name:clean(r.name),email:email(r.email)}:{name:'',email:''};
}
async function campaign(db,user,body,baseUrl) {
  await ensure(db);await actor(db,user);const text=content(body),type=kind(body.kind);
  if(!/^[a-zA-Z0-9-]{16,80}$/.test(body.request_key||''))fail('Refresh the composer and try again.');
  const [[existing]]=await db.query('SELECT id FROM crm_announcement_campaigns WHERE created_by=? AND request_key=?',[user.id,body.request_key]);if(existing)return existing;
  const audience=await resolve(db,user,type,body.selection);if(!audience.eligible)fail('No eligible email addresses in this audience.');
  if(body.audience_hash!==audience.audience_hash)fail('The audience changed since review. Go back and review recipients again.',409);
  const c=await db.getConnection();try{await c.beginTransaction();const [r]=await c.query('INSERT INTO crm_announcement_campaigns(kind,name,subject,html,selection_json,created_by,role_id,request_key,base_url,tracking,recipient_count,skipped_count) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[type,text.name,text.subject,text.html,JSON.stringify(body.selection),user.id,user.role_id,body.request_key,baseUrl,body.tracking?1:0,audience.eligible,audience.total-audience.eligible]);
    for(let i=0;i<audience.recipients.length;i+=500)await c.query('INSERT INTO crm_announcement_recipients(campaign_id,name,email,source_type,source_id,token) VALUES ?',[audience.recipients.slice(i,i+500).map(x=>[r.insertId,x.name,x.email,x.source_type,x.source_id,token()])]);
    await c.commit();return {id:r.insertId,...audience,recipients:undefined};
  }catch(e){await c.rollback();if(e.code==='ER_DUP_ENTRY'){const [[r]]=await db.query('SELECT id FROM crm_announcement_campaigns WHERE created_by=? AND request_key=?',[user.id,body.request_key]);if(r)return r;}throw e;}finally{c.release();}
}
async function ownCampaign(db,user,campaignId) {
  const [[c]]=await db.query('SELECT * FROM crm_announcement_campaigns WHERE id=?',[id(campaignId)]);if(!c||(Number(user.role_id)!==1&&Number(c.created_by)!==Number(user.id)))fail('Announcement not found.',404);return c;
}
async function action(db,user,campaignId,command) {
  await ensure(db);await actor(db,user);const c=await ownCampaign(db,user,campaignId);
  if(command==='retry') {
    const sender=await mail.load(db);if(!sender?.enabled||!sender.verified_at)fail('Enable and verify your company email before retrying.');
    const connection=await db.getConnection();try{await connection.beginTransaction();const [[fresh]]=await connection.query('SELECT status FROM crm_announcement_campaigns WHERE id=? FOR UPDATE',[c.id]);if(!['completed','paused'].includes(fresh.status))fail('Pause this campaign or wait for completion before retrying.',409);const [r]=await connection.query("UPDATE crm_announcement_recipients SET status='queued',error_code=NULL WHERE campaign_id=? AND status='failed' AND accepted_at IS NULL",[c.id]);if(!r.affectedRows)fail('No definite failures to retry. Accepted, bounced and uncertain emails are not replayed.',409);await connection.query("UPDATE crm_announcement_campaigns SET status='queued' WHERE id=?",[c.id]);await connection.commit();return {id:c.id,retried:r.affectedRows};}catch(e){await connection.rollback();throw e;}finally{connection.release();}
  }
  const transition={send:[['draft','paused'],'queued'],pause:[['queued'],'paused'],cancel:[['draft','queued','paused'],'cancelled']}[command];if(!transition)fail('Unknown action.');
  if(command==='send'){const sender=await mail.load(db);if(!sender?.enabled||!sender.verified_at)fail('Configure, enable and verify Your company email in Settings before sending.');}
  const [r]=await db.query('UPDATE crm_announcement_campaigns SET status=?,started_at=COALESCE(started_at,UTC_TIMESTAMP()) WHERE id=? AND status IN (?)',[transition[1],c.id,transition[0]]);if(!r.affectedRows)fail('This campaign changed or is already complete. Refresh its status.',409);return {id:c.id,status:transition[1]};
}
function rendered(c,r,brand={company_name:'',company_logo_url:'',website:c.base_url},options={}) {
  const unsubscribe=`${c.base_url}/api/announcements/public/unsubscribe/${r.token}`;
  return {...templates.render(c,r,brand,{...options,unsubscribe,trackingUrl:c.tracking?`${c.base_url}/api/announcements/public/open/${r.token}.gif`:''}),unsubscribe};
}
async function processTenant(db, options={}) {
  await ensure(db);const lock=await db.getConnection();let acquired=false,sent=0,lockName;
  try {
    const [[database]]=await lock.query('SELECT DATABASE() AS name');lockName='announcement:'+crypto.createHash('sha256').update(database.name).digest('hex').slice(0,40);
    const [[got]]=await lock.query('SELECT GET_LOCK(?,0) AS acquired',[lockName]);if(!got.acquired)return {sent};acquired=true;
    // A crash after SMTP acceptance is never replayed automatically.
    await db.query("UPDATE crm_announcement_recipients SET status='uncertain',error_code='WORKER_INTERRUPTED' WHERE status='sending' AND last_attempt_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 15 MINUTE)");
    const [[settings]]=await db.query('SELECT * FROM crm_announcement_settings WHERE id=1');
    const [[recent]]=await db.query('SELECT COUNT(*) n FROM crm_announcement_recipients WHERE last_attempt_at>DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE)');
    const budget=Math.max(0,Math.min(10,settings.per_minute-Number(recent.n)));if(!budget)return {sent};
    const [rows]=await db.query("SELECT r.* FROM crm_announcement_recipients r JOIN crm_announcement_campaigns c ON c.id=r.campaign_id WHERE r.status='queued' AND c.status='queued' ORDER BY r.id LIMIT ?",[budget]);
    let sender;const brandCache=new Map();
    for(const r of rows){
      const [[c]]=await db.query("SELECT * FROM crm_announcement_campaigns WHERE id=? AND status='queued'",[r.campaign_id]);if(!c)continue;
      try{await actor(db,{id:c.created_by,role_id:c.role_id});}catch{await db.query("UPDATE crm_announcement_campaigns SET status='paused' WHERE id=? AND status='queued'",[c.id]);continue;}
      const [[excluded]]=await db.query('SELECT email FROM crm_announcement_suppressions WHERE email=?',[r.email]);
      let accessible=true;
      if(r.source_type==='lead')accessible=await require('../models/leadModel').isLeadAccessibleByUser(r.source_id,c.role_id,c.created_by,db);
      if(['lead','customer'].includes(r.source_type)){const table=r.source_type==='lead'?'leads':'customers';const [[current]]=await db.query(`SELECT email FROM ${table} WHERE id=? AND ${table==='leads'?'is_deleted=0':"LOWER(COALESCE(status,'')) NOT IN ('archived','deleted')"}`,[r.source_id]);accessible=accessible&&!!current&&email(current.email)===r.email;}
      if(excluded||!accessible){await db.query("UPDATE crm_announcement_recipients SET status='skipped',error_code=? WHERE id=? AND status='queued'",[excluded?'SUPPRESSED':'RECIPIENT_CHANGED',r.id]);continue;}
      if(!sender) {try{if(!options.sender){const connection=await mail.load(db);if(!connection?.enabled||!connection.verified_at)return {sent};}sender=options.sender||await mail.mailer(db);}catch{return {sent};}}
      const [claim]=await db.query("UPDATE crm_announcement_recipients r JOIN crm_announcement_campaigns c ON c.id=r.campaign_id SET r.status='sending',r.last_attempt_at=UTC_TIMESTAMP() WHERE r.id=? AND r.status='queued' AND c.status='queued'",[r.id]);if(!claim.affectedRows)continue;
      let result;if(!brandCache.has(c.base_url)){const brand=await templates.branding(db,c.base_url,await mail.load(db));brandCache.set(c.base_url,{brand,attachment:await templates.logoAttachment(brand)});}const {brand,attachment}=brandCache.get(c.base_url);const body=rendered(c,r,brand,{inlineLogo:!!attachment});
      try{result=await sender.send({to:r.email,subject:body.subject,html:body.html,text:body.text,...(attachment?{attachments:[attachment]}:{}),headers:{'List-Unsubscribe':`<${body.unsubscribe}>`,'List-Unsubscribe-Post':'List-Unsubscribe=One-Click',...(settings.sendgrid_public_key?{'X-SMTPAPI':JSON.stringify({unique_args:{announcement_token:r.token},filters:{opentrack:{settings:{enable:c.tracking?1:0}}}})}:{})}},'announcement');}
      catch(e){await db.query('UPDATE crm_announcement_recipients SET status=?,error_code=? WHERE id=?',[['SMTP_DELIVERY_UNCERTAIN','ETIMEDOUT','ECONNRESET','ESOCKET'].includes(e.code)?'uncertain':'failed',clean(e.code||'SMTP_FAILED',80),r.id]);continue;}
      // Keep the database write outside the send catch: never resend after acceptance.
      await db.query("UPDATE crm_announcement_recipients SET status=IF(bounced_at IS NULL,'accepted','bounced'),accepted_at=UTC_TIMESTAMP(),message_id=?,error_code=NULL WHERE id=?",[result.messageId||null,r.id]);sent++;
    }
    await db.query("UPDATE crm_announcement_campaigns c SET status='completed' WHERE status='queued' AND NOT EXISTS(SELECT 1 FROM crm_announcement_recipients r WHERE r.campaign_id=c.id AND r.status IN ('queued','sending'))");
    return {sent};
  }finally{try{if(acquired)await lock.query('SELECT RELEASE_LOCK(?)',[lockName]);}finally{lock.release();}}
}
async function event(db,recipientId,eventType,eventKey,at) {
  if(!['open','delivered','bounce','failed','complaint','unsubscribe'].includes(eventType))return;
  if(!(at instanceof Date)||Number.isNaN(at.getTime()))fail('Invalid event date.');
  at=at.toISOString().slice(0,19).replace('T',' ');
  const c=await db.getConnection();try{await c.beginTransaction();
    const [[r]]=await c.query('SELECT * FROM crm_announcement_recipients WHERE id=? FOR UPDATE',[recipientId]);if(!r){await c.rollback();return;}
    const [insert]=await c.query('INSERT IGNORE INTO crm_announcement_events(event_key,recipient_id,event_type,event_at) VALUES (?,?,?,?)',[crypto.createHash('sha256').update(eventKey).digest('hex'),r.id,eventType,at]);if(!insert.affectedRows){await c.commit();return;}
    const field={open:'opened_at',delivered:'delivered_at',bounce:'bounced_at'}[eventType];if(field)await c.query(`UPDATE crm_announcement_recipients SET ${field}=COALESCE(${field},?)${eventType==='bounce'?",status='bounced'":''} WHERE id=?`,[at,r.id]);
    if(eventType==='failed')await c.query("UPDATE crm_announcement_recipients SET status=IF(bounced_at IS NULL,'failed','bounced'),error_code='PROVIDER_DROPPED' WHERE id=?",[r.id]);
    if(['bounce','complaint','unsubscribe'].includes(eventType))await c.query('INSERT INTO crm_announcement_suppressions(email,reason) VALUES (?,?) ON DUPLICATE KEY UPDATE reason=VALUES(reason)',[r.email,eventType]);
    await c.commit();
  }catch(e){await c.rollback();throw e;}finally{c.release();}
}
async function workspace(db,user,type,from,to,baseUrl) {
  await ensure(db);await actor(db,user);kind(type);
  const [templates]=await db.query('SELECT * FROM crm_announcement_templates ORDER BY updated_at DESC LIMIT 200');
  const [groups]=await db.query('SELECT g.*,COUNT(c.id) contact_count FROM crm_announcement_groups g LEFT JOIN crm_announcement_contacts c ON c.group_id=g.id WHERE g.kind=? GROUP BY g.id ORDER BY g.name',[type]);
  const filter=Number(user.role_id)===1?'':' AND c.created_by=?',args=[type,...(filter?[user.id]:[])];
  const [campaigns]=await db.query(`SELECT c.id,c.name,c.subject,c.status,c.recipient_count,c.skipped_count,c.created_at,c.started_at,COALESCE(SUM(r.accepted_at IS NOT NULL),0) accepted,COALESCE(SUM(r.delivered_at IS NOT NULL),0) delivered,COALESCE(SUM(r.opened_at IS NOT NULL),0) opened,COALESCE(SUM(r.bounced_at IS NOT NULL),0) bounced,COALESCE(SUM(r.status='failed'),0) failed,COALESCE(SUM(r.status='uncertain'),0) uncertain,COALESCE(SUM(r.status='queued'),0) queued FROM crm_announcement_campaigns c LEFT JOIN crm_announcement_recipients r ON r.campaign_id=c.id WHERE c.kind=?${filter} GROUP BY c.id ORDER BY c.id DESC LIMIT 100`,args);
  const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  if(!validDate(from)||!validDate(to)||from>to||(Date.parse(to)-Date.parse(from))>366*86400000)fail('Choose a valid date range up to one year.');
  // Cohort reporting: date is the send-attempt date in IST, not the date the campaign was drafted.
  const [daily]=await db.query(`SELECT DATE_FORMAT(DATE_ADD(r.last_attempt_at,INTERVAL 330 MINUTE),'%Y-%m-%d') date,COUNT(*) attempted,SUM(r.accepted_at IS NOT NULL) accepted,SUM(r.delivered_at IS NOT NULL) delivered,SUM(r.opened_at IS NOT NULL) opened,SUM(r.bounced_at IS NOT NULL) bounced,SUM(r.status='failed') failed,SUM(r.status='uncertain') uncertain FROM crm_announcement_recipients r JOIN crm_announcement_campaigns c ON c.id=r.campaign_id WHERE c.kind=?${filter} AND DATE_ADD(r.last_attempt_at,INTERVAL 330 MINUTE)>=? AND DATE_ADD(r.last_attempt_at,INTERVAL 330 MINUTE)<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY date ORDER BY date`,[...args,from,to]);
  const [[settings]]=await db.query('SELECT per_minute,sendgrid_public_key FROM crm_announcement_settings WHERE id=1');
  const smtp=await mail.load(db);
  const brand=await require('./announcementTemplates').branding(db,baseUrl,smtp);
  return {builtins:require('./announcementTemplates').catalogue(type),brand:{...brand,local_logo:undefined},templates,groups,campaigns,daily,settings:{...settings,sendgrid_public_key:Number(user.role_id)===1?settings.sendgrid_public_key:undefined,provider_events:!!settings.sendgrid_public_key},sender:{configured:!!smtp,enabled:!!smtp?.enabled,verified:!!smtp?.verified_at,from_email:smtp?.config.from_email||null,from_name:smtp?.config.from_name||null}};
}
module.exports={ensure,actor,previewRecipient,content,contacts,resolve,saveGroup,campaign,ownCampaign,action,rendered,processTenant,event,workspace,id,kind,esc,token};
