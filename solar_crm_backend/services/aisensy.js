const crypto = require('crypto');
const security = require('../utils/integrationSecurity');
const endpoint = 'https://backend.aisensy.com/campaign/t1/api/v2';
const automations=require('./aisensyAutomations');
const kinds = ['welcome', 'survey_confirmation', 'survey_reminder', 'thank_you'];
const defaultParams={welcome:['name'],survey_confirmation:['name','survey_date','survey_time','site_address'],survey_reminder:['name','survey_time','site_address'],thank_you:['name']};
const fields = ['name', 'survey_date', 'survey_time', 'site_address', 'customer_code', 'amount', 'engineer_name', 'engineer_phone', 'contact_note', 'followup_date', 'followup_time', 'next_action', 'assignee_name', 'assignee_phone'];
const ready = new WeakMap();
const fail = (message, status = 400) => { throw Object.assign(new Error(message), {status}); };
function phone(value) { const n = String(value || '').replace(/[\s()+-]/g, ''); const p = /^\d{10}$/.test(n) ? '91'+n : n; if (!/^[1-9]\d{10,14}$/.test(p)) fail('Enter a valid phone number with country code.'); return '+'+p; }
function validate(input) {
  if (!input || typeof input !== 'object') fail('Invalid settings.');
  const config = {consent_confirmed: input.consent_confirmed === true, thank_you_trigger: input.thank_you_trigger || 'conversion', reminder_hour: Number(input.reminder_hour ?? 8), suppressed: [], mappings: {}};
  if (!['conversion','payment'].includes(config.thank_you_trigger) || !Number.isInteger(config.reminder_hour) || config.reminder_hour < 0 || config.reminder_hour > 23) fail('Choose a valid thank-you trigger and reminder hour.');
  if (!Array.isArray(input.suppressed || []) || (input.suppressed || []).length > 1000) fail('Use up to 1000 excluded phone numbers.');
  config.suppressed = [...new Set((input.suppressed || []).filter(Boolean).map(phone))];
  for (const kind of kinds) {
    const m = input.mappings?.[kind] || {}, campaign = String(m.campaign || '').trim(), params = m.params || defaultParams[kind];
    if (campaign.length > 150 || /[\r\n\x00]/.test(campaign) || !Array.isArray(params) || params.length > 20 || params.some(p => !fields.includes(p))) fail('Use a campaign name and supported parameter fields in template order.');
    if (m.enabled && !campaign) fail('An enabled automation needs an exact live API campaign name.');
    const media_url=String(m.media_url||'').trim();
    if(media_url){let u;try{u=new URL(media_url);}catch{fail('Use a public HTTPS image URL.');}if(u.protocol!=='https:'||u.username||u.password||u.hash||media_url.length>2000||!u.hostname.includes('.')||/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)||u.hostname.includes(':'))fail('Use a public HTTPS image URL.');}
    config.mappings[kind] = {enabled: m.enabled === true, campaign, params,...(media_url?{media_url}:{})};
  }
  if(input.automations!==undefined){
    if(!Array.isArray(input.automations)||input.automations.length>50)fail('Use up to 50 automations.');
    const ids=new Set(),claimed=new Set();
    config.automations=input.automations.map(r=>{
      if(!r||typeof r!=='object'||!/^[-a-zA-Z0-9_]{1,32}$/.test(r.id||'')||ids.has(r.id)||!automations.triggers.includes(r.trigger))fail('Each automation needs a unique ID and supported CRM trigger.');ids.add(r.id);
      const name=String(r.name||'').trim();if(!name||name.length>100)fail('Enter an automation name up to 100 characters.');
      const params=r.params||[];if(!Array.isArray(params)||params.length>20)fail('Use up to 20 template variables.');
      const clean=params.map(p=>typeof p==='string'&&fields.includes(p)?p:p&&typeof p==='object'&&typeof p.literal==='string'&&p.literal.length<=1000?{literal:p.literal.trim()}:fail('Choose a CRM field or fixed text for each variable.'));
      if(clean.some(p=>typeof p==='string'&&!automations.availableFields(r.trigger).includes(p)))fail('Some variables are unavailable for the selected CRM trigger. Choose matching fields or fixed text.');
      const m=validate({mappings:{welcome:{...r,params:clean.map(p=>typeof p==='string'?p:'name')}}}).mappings.welcome;
      if(m.enabled&&clean.some(p=>typeof p==='object'&&!p.literal))fail('Enter fixed text for every enabled template variable.');
      const hour=Number(r.hour??8);if(!Number.isInteger(hour)||hour<0||hour>23)fail('Reminder hour must be between 0 and 23 IST.');
      if(m.enabled){const events=r.trigger==='survey_confirmation'?['survey_scheduled','survey_rescheduled']:[r.trigger];for(const event of events){if(claimed.has(event))fail('Only one enabled automation per CRM trigger. Turn off the existing one first.');claimed.add(event);}}
      return {...m,id:r.id,name,trigger:r.trigger,params:clean,hour};
    });
  }
  return config;
}
async function ensure(db) {
  if (!ready.has(db)) ready.set(db, (async () => {
    await db.query(`CREATE TABLE IF NOT EXISTS crm_aisensy_settings (id TINYINT PRIMARY KEY, config_json TEXT NOT NULL, secret_encrypted TEXT NOT NULL, enabled TINYINT NOT NULL DEFAULT 0, version VARCHAR(36) NOT NULL, cursor_json TEXT NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`);
    await db.query(`CREATE TABLE IF NOT EXISTS crm_aisensy_jobs (id CHAR(64) PRIMARY KEY, kind VARCHAR(32) NOT NULL, source_id BIGINT NULL, lead_id BIGINT NULL, payload_json TEXT NOT NULL, version VARCHAR(36) NOT NULL, status VARCHAR(24) NOT NULL DEFAULT 'queued', detail VARCHAR(160) NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, attempted_at DATETIME NULL, INDEX pending(status,created_at))`);
  })().catch(e => {ready.delete(db);throw e;}));
  await ready.get(db);
}
async function load(db) { const [[row]] = await db.query('SELECT * FROM crm_aisensy_settings WHERE id=1'); return row ? {...row, config: JSON.parse(row.config_json), cursor: JSON.parse(row.cursor_json)} : null; }
async function maxima(db) { const result = {}; for (const [key, table, col] of [['lead','leads','id'],['customer','customers','id'],['payment','invoice_payments','id'],['event','crm_lead_event_outbox','sequence_id']]) { const [[r]] = await db.query(`SELECT COALESCE(MAX(${col}),0) AS n FROM ${table}`); result[key] = Number(r.n); } return result; }
function publicSettings(row) { return {enabled: !!row?.enabled, configured_key: !!row?.secret_encrypted, config: row?.config ? {...row.config,automations:automations.rules(row.config)} : {...validate({}),automations:[]}, updated_at: row?.updated_at || null}; }
async function save(req) {
  await ensure(req.db); const config = validate(req.body.config), enabled = req.body.enabled === true;
  if (enabled && !config.consent_confirmed) fail('Confirm WhatsApp opt-in for recipients before enabling.');
  const key = String(req.body.api_key || '').trim(); if (key && (key.length < 16 || key.length > 4096 || /[\r\n]/.test(key))) fail('Enter a valid API Campaign key.');
  const c = await req.db.getConnection();
  try { await c.beginTransaction(); await c.query('SELECT id FROM crm_aisensy_settings WHERE id=1 FOR UPDATE'); const previous = await load(c);
    const secret = key ? security.encrypt({api_key:key}, `${req.clientInfo.id}:aisensy`) : previous?.secret_encrypted || '';
    if (enabled && !secret) fail('Save the AiSensy API Campaign key before enabling.');
    const maximaNow=await maxima(c),dynamic=Array.isArray(config.automations),cursor=dynamic&&previous?previous.cursor:maximaNow,version=dynamic&&previous?previous.version:crypto.randomUUID();
    if(dynamic){const oldRules=previous?automations.rules(previous.config):[];config.automations=config.automations.map(r=>{const old=oldRules.find(x=>x.id===r.id);const retain=old&&old.trigger===r.trigger&&old.enabled&&previous.enabled;return {...r,start:retain?(old.start||{...previous.cursor,at:0}):{...maximaNow,at:Date.now()}};});}

    await c.query('INSERT INTO crm_aisensy_settings(id,config_json,secret_encrypted,enabled,version,cursor_json) VALUES(1,?,?,?,?,?) ON DUPLICATE KEY UPDATE config_json=VALUES(config_json),secret_encrypted=VALUES(secret_encrypted),enabled=VALUES(enabled),version=VALUES(version),cursor_json=VALUES(cursor_json)', [JSON.stringify(config),secret,enabled?1:0,version,JSON.stringify(cursor)]);
    if(dynamic){const [jobs]=await c.query("SELECT id,kind,payload_json FROM crm_aisensy_jobs WHERE status IN ('queued','waiting_assignment')");for(const job of jobs){const rule=config.automations.find(r=>r.id===job.kind),before=previous&&automations.rules(previous.config).find(r=>r.id===job.kind);if(!enabled||!rule?.enabled||!before||automations.signature(rule)!==automations.signature(before))await c.query("UPDATE crm_aisensy_jobs SET status='cancelled',detail='Automation changed or disabled.' WHERE id=?",[job.id]);}}
    else await c.query("UPDATE crm_aisensy_jobs SET status='cancelled',detail='Settings changed; queued message cancelled.' WHERE status IN ('queued','waiting_assignment')"); await c.commit();
  } catch(e) {await c.rollback();throw e;} finally {c.release();}
  return publicSettings(await load(req.db));
}
function payload(mapping, data) {
  const params = mapping.params.map(f => { const v = typeof f==='object'?f.literal:f==='contact_note'?'Please save this number so you can recognise our call.':data[f]; if (v == null || !String(v).trim() || f==='site_address'&&/^(nil|null|undefined|not recorded)$/i.test(String(v).trim())) fail('Missing template field: '+f); if(['engineer_phone','assignee_phone'].includes(f))phone(v); return String(v).slice(0,1000); });
  return {campaignName:mapping.campaign, destination:phone(data.mobile_number), userName:String(data.name || 'Customer').slice(0,150), source:'Solar CRM', templateParams:params,...(mapping.media_url?{media:{url:mapping.media_url,filename:'confirmation.jpg'}}:{})};
}
function needsEngineer(mapping){return mapping?.params?.some(f=>['engineer_name','engineer_phone'].includes(f));}
async function leadContact(db,id){
 const [[lead]]=await db.query(`SELECT l.id AS lead_id,l.customer_name AS name,l.mobile_number,l.is_deleted,
 CASE WHEN ss.id IS NOT NULL THEN su.full_name ELSE lu.full_name END AS engineer_name,CASE WHEN ss.id IS NOT NULL THEN su.phone ELSE lu.phone END AS engineer_phone
 FROM leads l LEFT JOIN users lu ON lu.id=l.assigned_to AND lu.role_id=4 AND lu.is_deleted=0 AND LOWER(lu.status)='active'
 LEFT JOIN site_surveys ss ON ss.id=(SELECT MAX(s.id) FROM site_surveys s WHERE s.lead_id=l.id AND s.status='scheduled')
 LEFT JOIN users su ON su.id=ss.assigned_engineer_id AND su.role_id=4 AND su.is_deleted=0 AND LOWER(su.status)='active'
 WHERE l.id=?`,[id]);
 return lead;
}
function engineerReady(data){try{return !!data?.engineer_name&&!!phone(data.engineer_phone);}catch{return false;}}
async function queue(db,row,kind,id,data,sourceId=null) {
  const m = row.config.mappings[kind]; if (!m?.enabled) return;
  const key = crypto.createHash('sha256').update(kind+':'+id).digest('hex');
  let body={}, status='queued', detail=null;
  try {if(kind==='welcome'&&needsEngineer(m)&&!engineerReady(data)){status='waiting_assignment';detail='Waiting for an active assigned engineer with a valid phone.';}else{body=payload(m,data);if(kind.startsWith('survey_'))body._survey={date:data.survey_date,time:String(data.survey_time)};if(row.config.suppressed.includes(body.destination)){status='skipped';detail='Recipient excluded.';}}} catch(e){status='skipped';detail='Missing or invalid contact/template fields.';}
  await db.query('INSERT IGNORE INTO crm_aisensy_jobs(id,kind,source_id,lead_id,payload_json,version,status,detail) VALUES(?,?,?,?,?,?,?,?)',[key,kind,sourceId,data.lead_id || null,JSON.stringify(body),row.version,status,detail]);
}
async function refreshWaiting(db,row){
 const [jobs]=await db.query("SELECT id,lead_id,version FROM crm_aisensy_jobs WHERE kind='welcome' AND status='waiting_assignment' ORDER BY COALESCE(attempted_at,created_at),id LIMIT 100");
 for(const job of jobs){if(job.version!==row.version){await db.query("UPDATE crm_aisensy_jobs SET status='cancelled' WHERE id=?",[job.id]);continue;}
 const data=await leadContact(db,job.lead_id);
 if(!data||data.is_deleted){await db.query("UPDATE crm_aisensy_jobs SET status='skipped',detail='Lead is no longer active.' WHERE id=?",[job.id]);continue;}
 if(!engineerReady(data)){await db.query("UPDATE crm_aisensy_jobs SET attempted_at=NOW() WHERE id=?",[job.id]);continue;}
 try{const body=payload(row.config.mappings.welcome,data),excluded=row.config.suppressed.includes(body.destination);await db.query('UPDATE crm_aisensy_jobs SET status=?,payload_json=?,detail=? WHERE id=?',[excluded?'skipped':'queued',JSON.stringify(body),excluded?'Recipient excluded.':null,job.id]);}catch{}
 }
}
function dateOnly(v) {return v instanceof Date ? `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}` : String(v || '').slice(0,10);}
function localClock(now=new Date()) { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));return {date:`${p.year}-${p.month}-${p.day}`, time:`${p.hour}:${p.minute}`, hour:Number(p.hour)}; }
async function collect(db,now=new Date()) {
  const c = await db.getConnection();
  try { await c.beginTransaction(); await c.query('SELECT id FROM crm_aisensy_settings WHERE id=1 FOR UPDATE'); const row=await load(c); if(!row?.enabled){await c.commit();return;}
    if(Array.isArray(row.config.automations)){await automations.collect(c,row,module.exports,now);await c.commit();return;}
    const cursor=row.cursor;
    const [leads]=await c.query('SELECT id AS lead_id,id,customer_name AS name,mobile_number,is_deleted FROM leads WHERE id>? ORDER BY id LIMIT 100',[cursor.lead]);
    for(const lead of leads){if(!lead.is_deleted)await queue(c,row,'welcome',lead.id,needsEngineer(row.config.mappings.welcome)?await leadContact(c,lead.id):lead,lead.id);cursor.lead=Number(lead.id);}
    await refreshWaiting(c,row);
    const [customers]=await c.query('SELECT id,lead_id,customer_name AS name,mobile_number,customer_code,status FROM customers WHERE id>? ORDER BY id LIMIT 100',[cursor.customer]);
    for(const customer of customers){if(customer.lead_id && row.config.thank_you_trigger==='conversion' && String(customer.status).toLowerCase()==='active')await queue(c,row,'thank_you','conversion:'+customer.id,customer,customer.id);cursor.customer=Number(customer.id);}
    const [payments]=await c.query('SELECT p.id,p.amount,COALESCE(c.customer_name,l.customer_name) AS name,COALESCE(c.mobile_number,l.mobile_number) AS mobile_number,c.customer_code,i.lead_id FROM invoice_payments p JOIN invoices i ON i.id=p.invoice_id LEFT JOIN customers c ON c.id=i.customer_id LEFT JOIN leads l ON l.id=i.lead_id WHERE p.id>? ORDER BY p.id LIMIT 100',[cursor.payment]);
    for(const payment of payments){if(row.config.thank_you_trigger==='payment')await queue(c,row,'thank_you','payment:'+payment.id,payment,payment.id);cursor.payment=Number(payment.id);}
    const [events]=await c.query('SELECT sequence_id,payload FROM crm_lead_event_outbox WHERE sequence_id>? ORDER BY sequence_id LIMIT 200',[cursor.event]);
    for(const event of events){const e=typeof event.payload==='string'?JSON.parse(event.payload):event.payload;if(['Site Survey Scheduled','Survey Rescheduled'].includes(e.type)){
      const [[s]]=await c.query("SELECT s.*,u.full_name AS engineer_name,u.phone AS engineer_phone,l.customer_name AS name,l.mobile_number,l.address AS site_address,l.is_deleted,DATE_FORMAT(s.scheduled_date,'%Y-%m-%d') AS survey_date,s.scheduled_time AS survey_time FROM site_surveys s JOIN leads l ON l.id=s.lead_id LEFT JOIN users u ON u.id=s.assigned_engineer_id AND u.role_id=4 AND u.is_deleted=0 AND LOWER(u.status)='active' WHERE s.id=?",[e.relatedId]);
      if(s && !s.is_deleted && s.status==='scheduled')await queue(c,row,'survey_confirmation',`${s.id}:${s.survey_date}:${s.survey_time}`,s,s.id);
    }cursor.event=Number(event.sequence_id);}
    const clock=localClock();
    if(clock.hour>=row.config.reminder_hour && row.config.mappings.survey_reminder.enabled){
      const [surveys]=await c.query("SELECT s.*,u.full_name AS engineer_name,u.phone AS engineer_phone,l.customer_name AS name,l.mobile_number,l.address AS site_address,DATE_FORMAT(s.scheduled_date,'%Y-%m-%d') AS survey_date,s.scheduled_time AS survey_time FROM site_surveys s JOIN leads l ON l.id=s.lead_id LEFT JOIN users u ON u.id=s.assigned_engineer_id AND u.role_id=4 AND u.is_deleted=0 AND LOWER(u.status)='active' WHERE s.status='scheduled' AND s.scheduled_date=? AND l.is_deleted=0",[clock.date]);
      for(const s of surveys) if(String(s.survey_time).slice(0,5)>clock.time)await queue(c,row,'survey_reminder',`${s.id}:${s.survey_date}:${s.survey_time}`,s,s.id);
    }
    await c.query('UPDATE crm_aisensy_settings SET cursor_json=? WHERE id=1',[JSON.stringify(cursor)]);await c.commit();
  }catch(e){await c.rollback();throw e;}finally{c.release();}
}
async function send(apiKey,body,transport=fetch) {
  let response;try {response=await transport(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({apiKey,...body}),signal:AbortSignal.timeout(12000),redirect:'error'});}catch{ return {status:'unknown',detail:'Provider outcome unknown. Check AiSensy before sending again.'}; }
  let data;try{data=await response.json();}catch{return {status:'unknown',detail:'Unreadable provider response. Check AiSensy before sending again.'};}
  if(!response.ok || data?.success===false || ['error','failed','failure'].includes(String(data?.status || '').toLowerCase()) || Number(data?.statusCode)>=400 || data?.error)return {status:'failed',detail:`Provider rejected request (HTTP ${response.status}). Check key, campaign, parameters and account balance.`};
  return {status:'accepted',detail:'Accepted by AiSensy. Delivery is not confirmed by this connector.'};
}
async function dispatch(db,clientId,transport=fetch) {
  for(let i=0;i<5;i++){
    const c=await db.getConnection();let job,row;
    try{await c.beginTransaction();await c.query('SELECT id FROM crm_aisensy_settings WHERE id=1 FOR UPDATE');row=await load(c);if(!row?.enabled){await c.commit();return;}
      const [[next]]=await c.query("SELECT * FROM crm_aisensy_jobs WHERE status='queued' ORDER BY created_at,id LIMIT 1 FOR UPDATE");job=next;if(!job){await c.commit();return;}
      if(Array.isArray(row.config.automations)){
        if(job.lead_id){const [[lead]]=await c.query('SELECT is_deleted FROM leads WHERE id=?',[job.lead_id]);if(!lead||lead.is_deleted){await c.query("UPDATE crm_aisensy_jobs SET status='skipped',detail='Lead is no longer active.' WHERE id=?",[job.id]);await c.commit();continue;}}
        const prepared=await automations.prepare(c,row,job,module.exports);
        if(prepared.status){await c.query('UPDATE crm_aisensy_jobs SET status=?,detail=? WHERE id=?',[prepared.status,prepared.detail,job.id]);await c.commit();continue;}
        job.payload_json=JSON.stringify(prepared.body);await c.query("UPDATE crm_aisensy_jobs SET payload_json=?,status='sending',attempted_at=NOW() WHERE id=?",[job.payload_json,job.id]);await c.commit();
      }else{
      if(job.version!==row.version){await c.query("UPDATE crm_aisensy_jobs SET status='cancelled' WHERE id=?",[job.id]);await c.commit();continue;}
      if(job.lead_id){const [[lead]]=await c.query('SELECT is_deleted FROM leads WHERE id=?',[job.lead_id]);if(!lead || lead.is_deleted){await c.query("UPDATE crm_aisensy_jobs SET status='skipped',detail='Lead is no longer active.' WHERE id=?",[job.id]);await c.commit();continue;}}
      if(job.kind==='welcome'&&needsEngineer(row.config.mappings.welcome)){
        const data=await leadContact(c,job.lead_id);
        if(!engineerReady(data)){await c.query("UPDATE crm_aisensy_jobs SET status='waiting_assignment',detail='Waiting for an active assigned engineer with a valid phone.' WHERE id=?",[job.id]);await c.commit();continue;}
        const body=payload(row.config.mappings.welcome,data);
        if(row.config.suppressed.includes(body.destination)){await c.query("UPDATE crm_aisensy_jobs SET status='skipped',detail='Recipient excluded.' WHERE id=?",[job.id]);await c.commit();continue;}
        job.payload_json=JSON.stringify(body);await c.query('UPDATE crm_aisensy_jobs SET payload_json=? WHERE id=?',[job.payload_json,job.id]);
      }
      if(job.kind.startsWith('survey_')){const [[s]]=await c.query('SELECT status,DATE_FORMAT(scheduled_date,\'%Y-%m-%d\') AS date,scheduled_time FROM site_surveys WHERE id=?',[job.source_id]);const b=JSON.parse(job.payload_json);if(!s || s.status!=='scheduled' || (b._survey && (s.date!==b._survey.date || String(s.scheduled_time)!==b._survey.time)) || (job.kind==='survey_reminder' && (s.date!==localClock().date || String(s.scheduled_time).slice(0,5)<=localClock().time))){await c.query("UPDATE crm_aisensy_jobs SET status='skipped',detail='Survey cancelled or no longer due.' WHERE id=?",[job.id]);await c.commit();continue;}}
      await c.query("UPDATE crm_aisensy_jobs SET status='sending',attempted_at=NOW() WHERE id=?",[job.id]);await c.commit();
      }
    }catch(e){await c.rollback();throw e;}finally{c.release();}
    const body=JSON.parse(job.payload_json);for(const key of Object.keys(body))if(key.startsWith('_'))delete body[key];let result;
    try {const secret=security.decrypt(row.secret_encrypted,`${clientId}:aisensy`);result=await send(secret.api_key,body,transport);}catch{result={status:'failed',detail:'API key unavailable. Save the connection key again.'};}
    await db.query('UPDATE crm_aisensy_jobs SET status=?,detail=? WHERE id=? AND status=\'sending\'',[result.status,result.detail,job.id]);
  }
}
let running=false,timer;
async function run(){if(running)return;running=true;try{const {masterDb}=require('../config/masterDb'),{getClientPool}=require('../config/clientDb');const [clients]=await masterDb.query("SELECT id,db_name FROM clients WHERE status IN ('Active','Expiring Soon','Grace Period')");for(const client of clients){try{const db=getClientPool(client.db_name);const [tables]=await db.query("SHOW TABLES LIKE 'crm_aisensy_settings'");if(!tables.length)continue;const row=await load(db);if(!row?.enabled)continue;await ensure(db);await db.query("UPDATE crm_aisensy_jobs SET status='unknown',detail='Interrupted attempt. Check AiSensy before sending again.' WHERE status='sending' AND attempted_at<DATE_SUB(NOW(),INTERVAL 5 MINUTE)");await collect(db);await dispatch(db,client.id);}catch(e){console.error('AiSensy worker deferred:',e.code||e.name);}}}finally{running=false;}}
function start(){if(timer)return;timer=setInterval(()=>run().catch(e=>console.error('AiSensy worker:',e.code||e.name)),30000);timer.unref();}
module.exports={ensure,load,validate,phone,payload,publicSettings,save,queue,collect,send,dispatch,start,localClock,kinds,fields,leadContact,engineerReady,needsEngineer,refreshWaiting};
