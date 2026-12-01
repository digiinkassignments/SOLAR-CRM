const events = require('./leadActivityEvents');
const {localAt} = require('./leadStateSummary');
const {instant} = require('./leadAlerts');
async function hasTable(db,name) {
  const [rows]=await db.query('SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?',[name]);
  return rows.length>0;
}
async function reconcile(db,now=new Date()) {
  await events.prepare(db);
  const [[config]]=await db.query('SELECT started_at FROM crm_lead_event_config WHERE id=1');
  const startedAt=instant(config.started_at);
  // Reconstruct only facts present in stored records. Historical recipients are never guessed.
  const [projects]=await db.query(`SELECT p.id,p.lead_id,p.project_number,p.created_by,p.created_at FROM projects p JOIN leads l ON l.id=p.lead_id AND l.is_deleted=0 WHERE p.is_deleted=0
    AND NOT EXISTS (SELECT 1 FROM lead_activity_logs a WHERE a.lead_id=p.lead_id AND a.related_type='project' AND a.related_id=p.id AND a.action_type IN ('Project Created','Moved to Customers'))
    ORDER BY p.id LIMIT 100`);
  for (const p of projects) await events.enqueue(db,{key:'project:created:'+p.id,leadId:p.lead_id,type:'Project Created',actorId:p.created_by,
    text:`Project ${p.project_number} created.`,relatedType:'project',relatedId:p.id,occurredAt:p.created_at,notify:instant(p.created_at)>=startedAt});
  const [quotes]=await db.query(`SELECT q.id,q.lead_id,q.quotation_number,q.created_by,q.created_at FROM quotations q JOIN leads l ON l.id=q.lead_id AND l.is_deleted=0
    WHERE NOT EXISTS (SELECT 1 FROM lead_activity_logs a WHERE a.lead_id=q.lead_id AND a.related_type='quotation' AND a.related_id=q.id AND a.action_type='Quotation Created') ORDER BY q.id LIMIT 100`);
  for (const q of quotes) await events.enqueue(db,{key:'quotation:created:'+q.id,leadId:q.lead_id,type:'Quotation Created',actorId:q.created_by,text:`Quotation ${q.quotation_number} generated.`,relatedType:'quotation',relatedId:q.id,occurredAt:q.created_at,notify:instant(q.created_at)>=startedAt});
  const [accepted]=await db.query(`SELECT q.id,q.lead_id,q.quotation_number,q.accepted_at FROM quotations q JOIN leads l ON l.id=q.lead_id AND l.is_deleted=0 WHERE q.status='Accepted' AND q.accepted_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM lead_activity_logs a WHERE a.lead_id=q.lead_id AND a.related_type='quotation' AND a.related_id=q.id AND a.action_type='Quotation Accepted') ORDER BY q.id LIMIT 100`);
  for (const q of accepted) await events.enqueue(db,{key:'quotation:accepted:'+q.id,leadId:q.lead_id,type:'Quotation Accepted',text:`Quotation ${q.quotation_number} acceptance recorded.`,relatedType:'quotation',relatedId:q.id,newValue:'Accepted',occurredAt:q.accepted_at,notify:false});
  const today=require('./salesWorkflow').localClock('Asia/Kolkata',now).date;
  const [expired]=await db.query(`SELECT q.id,q.lead_id,q.quotation_number,q.valid_until FROM quotations q JOIN leads l ON l.id=q.lead_id AND l.is_deleted=0 WHERE LOWER(q.status)='sent' AND q.valid_until<?`,[today]);
  for (const quote of expired) {
    const date=localAt(quote.valid_until,null);
    const deadline=instant(date+'T23:59:59+05:30');
    await events.enqueue(db,{key:`quotation:expired:${quote.id}:${date}`,leadId:quote.lead_id,type:'Quotation Expired',text:`Quotation ${quote.quotation_number} validity ended on ${date}. Review the next sales action.`,relatedType:'quotation',relatedId:quote.id,metadata:{valid_until:date},notify:deadline>=startedAt});
  }
  if (await hasTable(db,'quotation_revisions')) {
    const [revisions]=await db.query(`SELECT r.*,q.lead_id,q.quotation_number FROM quotation_revisions r JOIN quotations q ON q.id=r.quotation_id JOIN leads l ON l.id=q.lead_id AND l.is_deleted=0
      WHERE r.revision_number>1 AND NOT EXISTS (SELECT 1 FROM lead_activity_logs a WHERE a.lead_id=q.lead_id AND a.related_type='quotation' AND a.related_id=q.id AND a.action_type='Quotation Revised' AND a.new_value=CAST(r.revision_number AS CHAR)) ORDER BY r.id LIMIT 100`);
    for (const r of revisions) await events.enqueue(db,{key:`quotation:revision:${r.quotation_id}:${r.revision_number}`,leadId:r.lead_id,type:'Quotation Revised',actorId:r.created_by,text:`Quotation ${r.quotation_number} revision ${r.revision_number} saved.`,relatedType:'quotation',relatedId:r.quotation_id,oldValue:String(r.revision_number-1),newValue:String(r.revision_number),occurredAt:r.created_at,notify:instant(r.created_at)>=startedAt});
  }
  const [completed]=await db.query(`SELECT s.*,u.full_name AS engineer_name FROM site_surveys s JOIN leads l ON l.id=s.lead_id AND l.is_deleted=0 LEFT JOIN users u ON u.id=s.assigned_engineer_id WHERE s.status='completed'
    AND NOT EXISTS (SELECT 1 FROM lead_activity_logs a WHERE a.lead_id=s.lead_id AND a.related_type='survey' AND a.related_id=s.id AND a.action_type='Survey Completed') ORDER BY s.id LIMIT 100`);
  for (const survey of completed) await events.enqueue(db,{key:'survey:completed:'+survey.id,leadId:survey.lead_id,type:'Survey Completed',text:`Survey completion recorded. Result: ${survey.feasibility_verdict || 'Not recorded'}.`,relatedType:'survey',relatedId:survey.id,metadata:{verdict:survey.feasibility_verdict,capacity_kw:survey.proposed_capacity_kw,engineer_name:survey.engineer_name},occurredAt:survey.completed_at || survey.updated_at,engineerIds:[survey.assigned_engineer_id],notify:instant(survey.completed_at || survey.updated_at)>=startedAt});
  if (await hasTable(db,'project_stage_logs')) {
    const [stages]=await db.query(`SELECT g.*,p.lead_id,p.project_number FROM project_stage_logs g JOIN projects p ON p.id=g.project_id JOIN leads l ON l.id=p.lead_id AND l.is_deleted=0
      WHERE p.is_deleted=0 AND g.from_stage IS NOT NULL AND NOT EXISTS (SELECT 1 FROM lead_activity_logs a WHERE a.lead_id=p.lead_id AND JSON_UNQUOTE(JSON_EXTRACT(a.metadata,'$.stage_log_id'))=CAST(g.id AS CHAR)) ORDER BY g.id LIMIT 100`);
    for (const stage of stages) await events.enqueue(db,{key:'project:stage:'+stage.id,leadId:stage.lead_id,type:'Project Stage Changed',actorId:stage.changed_by,text:`Project ${stage.project_number}: ${stage.from_stage} to ${stage.to_stage}.`,relatedType:'project',relatedId:stage.project_id,oldValue:stage.from_stage,newValue:stage.to_stage,occurredAt:stage.created_at,metadata:{stage_log_id:stage.id},notify:instant(stage.created_at)>=startedAt});
  }
  for (const table of ['customer_documents','survey_documents']) {
    if (!await hasTable(db,table)) continue;
    const survey=table==='survey_documents';
    const [docs]=await db.query(`SELECT d.id,${survey?'s.lead_id':'d.lead_id'} AS lead_id,${survey?'d.category':'d.document_type'} AS category,${survey?'d.uploaded_by':'NULL'} AS actor,${survey?'d.created_at':'d.uploaded_at'} AS created_at ${survey?',s.id AS survey_id':''}
      FROM ${table} d ${survey?'JOIN site_surveys s ON s.id=d.survey_id':''} JOIN leads l ON l.id=${survey?'s.lead_id':'d.lead_id'} AND l.is_deleted=0
      WHERE NOT EXISTS (SELECT 1 FROM lead_activity_logs a WHERE a.lead_id=l.id AND JSON_UNQUOTE(JSON_EXTRACT(a.metadata,'$.source_table'))='${table}' AND JSON_UNQUOTE(JSON_EXTRACT(a.metadata,'$.document_id'))=CAST(d.id AS CHAR)) ORDER BY d.id LIMIT 100`);
    for (const d of docs) await events.enqueue(db,{key:`document:${table}:${d.id}`,leadId:d.lead_id,type:'Document Uploaded',actorId:d.actor,
      text:`${String(d.category || 'Customer').replaceAll('_',' ')} document uploaded.`,relatedType:survey?'survey':null,relatedId:d.survey_id || null,
      metadata:{source_table:table,document_id:d.id,category:d.category},occurredAt:d.created_at,notify:instant(d.created_at)>=startedAt});
  }
  if (await hasTable(db,'crm_field_files')) {
    const [files]=await db.query(`SELECT f.id,f.uploaded_by,f.created_at,e.resource_type,e.resource_id,COALESCE(s.lead_id,p.lead_id) AS lead_id FROM crm_field_files f JOIN crm_field_entries e ON e.id=f.entry_id LEFT JOIN site_surveys s ON e.resource_type='survey' AND s.id=e.resource_id LEFT JOIN projects p ON e.resource_type='project' AND p.id=e.resource_id JOIN leads l ON l.id=COALESCE(s.lead_id,p.lead_id) AND l.is_deleted=0
      WHERE NOT EXISTS (SELECT 1 FROM lead_activity_logs a WHERE a.lead_id=l.id AND JSON_UNQUOTE(JSON_EXTRACT(a.metadata,'$.source_table'))='crm_field_files' AND JSON_UNQUOTE(JSON_EXTRACT(a.metadata,'$.document_id'))=CAST(f.id AS CHAR)) ORDER BY f.id LIMIT 100`);
    for (const file of files) await events.enqueue(db,{key:'document:crm_field_files:'+file.id,leadId:file.lead_id,type:'Document Uploaded',actorId:file.uploaded_by,text:'Field photo or document evidence uploaded.',relatedType:file.resource_type,relatedId:file.resource_id,metadata:{source_table:'crm_field_files',document_id:file.id,category:'field_evidence'},occurredAt:file.created_at,notify:instant(file.created_at)>=startedAt});
  }
  const [leads]=await db.query(`SELECT id,next_follow_up_date,next_follow_up_time FROM leads WHERE is_deleted=0 AND status NOT IN ('Won','Lost','Invalid','Not Interested') AND next_follow_up_date IS NOT NULL`);
  for (const lead of leads) {
    const at=localAt(lead.next_follow_up_date,lead.next_follow_up_time);
    const deadline=at?.includes('T')?instant(at):instant(at+'T23:59:59+05:30');
    if (deadline>now.getTime()-15*60000 || !Number.isFinite(deadline)) continue;
    await events.enqueue(db,{key:`followup:missed:${lead.id}:${at}`,leadId:lead.id,type:'Follow-up Missed',notify:deadline>=startedAt,text:`Follow-up due ${at} (IST) is overdue.`,metadata:{due_at:at},notificationText:'A scheduled lead follow-up is overdue. Review the lead next action.'});
  }
  const [surveys]=await db.query(`SELECT s.id,s.lead_id,s.scheduled_date,s.scheduled_time,s.assigned_engineer_id FROM site_surveys s JOIN leads l ON l.id=s.lead_id WHERE l.is_deleted=0 AND s.status='scheduled'`);
  for (const survey of surveys) {
    const at=localAt(survey.scheduled_date,survey.scheduled_time);
    const deadline=at?.includes('T')?instant(at):instant(at+'T23:59:59+05:30');
    if (deadline>now.getTime()-15*60000 || !Number.isFinite(deadline)) continue;
    await events.enqueue(db,{key:`survey:missed:${survey.id}:${at}`,leadId:survey.lead_id,type:'Survey Missed',notify:deadline>=startedAt,text:`Scheduled survey at ${at} (IST) has not been marked complete.`,relatedType:'survey',relatedId:survey.id,engineerIds:[survey.assigned_engineer_id],metadata:{scheduled_at:at},notificationText:'A booked site survey is overdue and has not been marked complete.'});
  }
  await events.drain(db);
}
module.exports={reconcile};
