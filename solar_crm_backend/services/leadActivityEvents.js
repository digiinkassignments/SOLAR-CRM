const crypto = require('crypto');
const ready = new WeakMap();
const keyHash = key => crypto.createHash('sha256').update(String(key)).digest('hex');
async function prepare(db) {
  // A caller-owned transaction must be prepared using its pool before it begins.
  if (!db.getConnection) return;
  if (!ready.has(db)) ready.set(db, (async () => {
    await require('./leadActivityTimeline').ensure(db);
    await require('./salesWorkflow').ensure(db);
    await db.query(`CREATE TABLE IF NOT EXISTS crm_lead_event_outbox (
      event_key CHAR(64) PRIMARY KEY, lead_id BIGINT NOT NULL, payload JSON NOT NULL,
      occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, processed_at DATETIME NULL,
      attempts INT NOT NULL DEFAULT 0, next_attempt_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_error VARCHAR(80) NULL, INDEX idx_pending (processed_at,next_attempt_at),INDEX idx_lead (lead_id)
    ) ENGINE=InnoDB`);
    try { await db.query('ALTER TABLE crm_lead_event_outbox ADD COLUMN sequence_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE'); } catch(e) { if(e.code !== 'ER_DUP_FIELDNAME') throw e; }
    await db.query('CREATE TABLE IF NOT EXISTS crm_lead_event_config (id TINYINT PRIMARY KEY,started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)');
    await db.query('INSERT IGNORE INTO crm_lead_event_config (id) VALUES (1)');
  })().catch(error => { ready.delete(db); throw error; }));
  await ready.get(db);
}
async function enqueue(db, event) {
  if (!event.leadId) return;
  if(!event.skipTimeline)require('./activityV2').validate({...event,eventType:event.type});
  await prepare(db);
  if(event.relatedType==='quotation'&&event.relatedId&&!event.skipTimeline){
    const [[q]]=await db.query('SELECT quotation_number,total_amount,revision_number,valid_until FROM quotations WHERE id=? AND lead_id=?',[event.relatedId,event.leadId]);
    if(q)event={...event,metadata:{quote_number:q.quotation_number,quote_amount:q.total_amount,quote_version:q.revision_number,valid_until:q.valid_until,...event.metadata}};
  }
  if(event.type==='Document Uploaded'&&event.metadata?.document_id){const name=await require('./activityV2').documentName(db,event.metadata,event.leadId);event={...event,metadata:{...event.metadata,document_name:name||event.metadata.document_name||null}};}
  const [[lead]] = await db.query('SELECT l.assigned_to,u.manager_id FROM leads l LEFT JOIN users u ON u.id=l.assigned_to WHERE l.id=?',[event.leadId]);
  if (!lead) return;
  const recipients = [...new Set([lead.assigned_to,lead.manager_id,...(event.engineerIds || [])].filter(Boolean).map(Number))];
  const payload = {...event,recipients};
  await db.query(`INSERT IGNORE INTO crm_lead_event_outbox (event_key,lead_id,payload,occurred_at) VALUES (?,?,?,COALESCE(?,NOW()))`,
    [keyHash(event.key),event.leadId,JSON.stringify(payload),event.occurredAt || null]);
}
async function safe(db,event) {
  try { await enqueue(db,event); }
  catch(error) { console.error('Lead event enqueue failed:',error.code || error.name); }
}
async function drain(db, leadIds = null) {
  if (Array.isArray(leadIds)) { leadIds=leadIds.map(Number).filter(id=>Number.isSafeInteger(id)&&id>0);if (!leadIds.length) return; }
  await prepare(db);
  const c = await db.getConnection();
  const pushes=[];
  try {
    await c.beginTransaction();
    const selected = Array.isArray(leadIds) && leadIds.length ? [...new Set(leadIds.map(Number))] : null;
    const [rows] = await c.query(`SELECT * FROM crm_lead_event_outbox WHERE processed_at IS NULL AND next_attempt_at<=NOW()
      ${selected ? `AND lead_id IN (${selected.map(()=>'?').join(',')})` : ''} ORDER BY occurred_at,sequence_id LIMIT 100 FOR UPDATE`,selected || []);
    for (const row of rows) {
      const event = typeof row.payload==='string' ? JSON.parse(row.payload) : row.payload;
      const [[lead]] = await c.query('SELECT id,is_deleted FROM leads WHERE id=?',[row.lead_id]);
      if (lead) {
        const [[actor]] = await c.query('SELECT id FROM users WHERE id=?',[event.actorId || 0]);
        if (!event.skipTimeline && require('./activityV2').businessTypes.includes(event.type)) await c.query(`INSERT INTO lead_activity_logs (lead_id,action_type,remark,performed_by,old_value,new_value,related_type,related_id,metadata,visibility,created_at)
          VALUES (?,?,?,?,?,?,?,?,?,'all',?)`,[row.lead_id,event.type,event.text,actor?.id || null,event.oldValue || null,event.newValue || null,event.relatedType || null,event.relatedId || null,JSON.stringify({...event.metadata,event_key:row.event_key}),row.occurred_at]);
        let shouldNotify=event.notify !== false && !lead.is_deleted;
        if (shouldNotify && event.type==='Follow-up Missed') {
          const [[current]]=await c.query('SELECT status,next_follow_up_date,next_follow_up_time FROM leads WHERE id=?',[row.lead_id]);
          shouldNotify=!['Won','Lost','Invalid','Not Interested'].includes(current?.status) && require('./leadStateSummary').localAt(current?.next_follow_up_date,current?.next_follow_up_time)===event.metadata?.due_at;
        }
        if (shouldNotify && event.type==='Survey Missed') {
          const [[current]]=await c.query('SELECT status,scheduled_date,scheduled_time FROM site_surveys WHERE id=?',[event.relatedId]);
          shouldNotify=current?.status==='scheduled' && require('./leadStateSummary').localAt(current.scheduled_date,current.scheduled_time)===event.metadata?.scheduled_at;
        }
        if (shouldNotify) {
          for (const userId of event.recipients || []) {
            const [[user]] = await c.query("SELECT id,role_id FROM users WHERE id=? AND is_deleted=0 AND LOWER(status)='active'",[userId]);
            if (!user) continue;
            const engineer=Number(user.role_id)===4;
            if (engineer && event.relatedType!=='survey') continue;
            const title=event.type;
            const body=engineer ? 'Your survey assignment or visit status changed. Check your assigned survey workspace or contact the coordinator.' : event.notificationText || event.text;
            const type=engineer?'survey_updated':'lead_activity';
            let referenceId=row.lead_id;
            if (engineer) {
              const [[assigned]]=await c.query('SELECT id FROM site_surveys WHERE id=? AND assigned_engineer_id=?',[event.relatedId,userId]);
              referenceId=assigned?.id || null;
            }
            await c.query('INSERT INTO notifications (user_id,title,body,type,reference_id) VALUES (?,?,?,?,?)',[userId,title,body,type,referenceId]);
            pushes.push({userId,title,body,type,referenceId});
          }
        }
      }
      await c.query('UPDATE crm_lead_event_outbox SET processed_at=NOW(),last_error=NULL WHERE event_key=?',[row.event_key]);
    }
    await c.commit();
  } catch(error) {
    await c.rollback();
    pushes.length=0;
    console.error('Lead event delivery retry scheduled:',error.code || error.name);
    await db.query("UPDATE crm_lead_event_outbox SET attempts=attempts+1,last_error=?,next_attempt_at=DATE_ADD(NOW(),INTERVAL 5 MINUTE) WHERE processed_at IS NULL AND next_attempt_at<=NOW()",[String(error.code || error.name).slice(0,80)]);
  } finally { c.release(); }
  await Promise.all(pushes.map(({userId,...notification})=>require('./notificationService').pushToUser(userId,notification,db)));
}
async function delivery(db,status) {
  await prepare(db);
  const [[message]]=await db.query('SELECT lead_id FROM crm_lead_event_outbox WHERE event_key=?',[keyHash('whatsapp:accepted:'+status.id)]);
  if (!message) {
    const [[source]]=await db.query("SELECT lead_id FROM crm_integration_events WHERE provider='whatsapp' AND external_id=? AND lead_id IS NOT NULL",[status.id]);
    if (source) return deliveryFromLead(db,source.lead_id,status);
  }
  if (!message || !['sent','delivered','read','failed'].includes(status.status)) return;
  return deliveryFromLead(db,message.lead_id,status);
}
async function deliveryFromLead(db,leadId,status) {
  if (!['sent','delivered','read','failed'].includes(status.status)) return;
  await enqueue(db,{key:`whatsapp:${status.id}:${status.status}`,leadId,type:'WhatsApp '+status.status,
    text:`WhatsApp provider confirmed message ${status.status}.`,metadata:{message_id:status.id,delivery_status:status.status},notify:status.status==='failed'});
}
async function whatsappOpened(req,res) {
  try {
    if (![1,2,3].includes(Number(req.user.role_id)) || !await require('../models/leadModel').isLeadAccessibleByUser(req.params.id,req.user.role_id,req.user.id,req.db)) return res.sendStatus(404);
    await enqueue(req.db,{key:'whatsapp:opened:'+crypto.randomUUID(),leadId:req.params.id,type:'WhatsApp Opened',actorId:req.user.id,text:'WhatsApp chat opened from CRM. Message sending and delivery are not verified.',notify:false});
    await drain(req.db,[req.params.id]);
    res.json({success:true});
  } catch(error) { res.status(503).json({success:false,message:'Could not record WhatsApp activity.'}); }
}
module.exports={prepare,enqueue,safe,drain,delivery,whatsappOpened};
