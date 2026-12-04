const state = require('./leadStateSummary');
const timeline = require('./leadActivityTimeline');
const model = require('../models/leadModel');
const fail = (message, status = 400, extra = {}) => { throw Object.assign(new Error(message), { status, ...extra }); };
function quoteReason(lead) {
  if (['Won','On Hold','Lost','Invalid'].includes(lead.status)) return 'Reopen this lead before generating a quotation.';
  if (lead.next_survey?.status === 'scheduled') return 'Complete or cancel the booked survey first.';
  if (!['Qualified','Site Survey Done','Quotation Sent','Negotiation'].includes(lead.status)) return 'Qualify the lead before generating a quotation.';
  return null;
}
async function guardQuote(db, id, user) {
  if (![1,2,3].includes(Number(user.role_id)) || !await model.isLeadAccessibleByUser(id,user.role_id,user.id,db)) fail('Lead not found in your workspace.',404);
  await timeline.ensure(db);
  const [rows] = await db.query('SELECT * FROM leads WHERE id=? AND is_deleted=0',[id]);
  if (!rows.length) fail('Lead not found.',404);
  const lead = (await state.load(db,rows)).get(Number(id));
  const reason = quoteReason(lead);
  if (reason) fail(reason,409);
}
async function applyStatus(c,lead,summary,body,reason='',dryRun=false) {
  let eventType,oldValue,newValue;
        const target = state.canonical(body.status);
        if (target===summary.status) fail('Choose a different status.');
        if (summary.status==='Won') fail('A won lead must be managed through its customer and project workspace.',409);
        if (summary.next_survey?.status==='scheduled' && ['On Hold','Lost','Invalid'].includes(target)) fail('Cancel the scheduled survey before closing or holding this lead.',409);
        await state.validateChange(c,lead,target,reason);
        const [notes] = await c.query("SELECT id,remark FROM lead_activity_logs WHERE lead_id=? AND is_deleted=0 AND remark IS NOT NULL AND action_type IN ('Manual Remark','Follow-up Added','Lead Closed') ORDER BY created_at DESC,id DESC LIMIT 1",[lead.id]);
        const note = notes[0];
        const conflict = !['On Hold','Lost','Invalid'].includes(target) && /another vendor|other vendor|already signed|not interested|wrong number|duplicate|fake lead|dusre vendor|doosre vendor/i.test(note?.remark || lead.lost_reason || '');
        if (conflict && !(body.confirm_contradiction===true && Number(body.conflict_activity_id)===Number(note?.id || 0))) {
          fail('The latest discussion conflicts with this status. Confirm the change to continue; a reason is optional.',409,{code:'STATUS_CONTRADICTION',conflict_activity_id:note?.id || 0});
        }
        if (target==='Quotation Sent' && !summary.linked_quotation) fail('Send a quotation before using Quotation Sent.',409);
        let revisit = null;
        if (target==='On Hold') {
          const date=String(body.revisit_date || '');
          const time=String(body.revisit_time || '');
          if (!require('./field/definitions').validDate(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) fail('On Hold requires a revisit date and exact time.');
          revisit = state.localAt(date,time);
          if (new Date(revisit).getTime()<=Date.now()) fail('Choose a future revisit date and time.');
          if(!dryRun) await c.query("UPDATE leads SET next_follow_up_date=?,next_follow_up_time=?,next_action='Revisit lead' WHERE id=?",[date,time,lead.id]);
        }
        const closed = ['Won','Lost','Invalid'].includes(target);
        if(!dryRun) await c.query('UPDATE leads SET status=?,closed_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=?',[target,closed?new Date():null,lead.id]);
        eventType=['Lost','On Hold','Invalid'].includes(summary.status) && !['Lost','On Hold','Invalid'].includes(target) ? 'Lead Reopened' : target==='Won' ? 'Lead Won' : target==='Lost' ? 'Lead Lost' : target==='On Hold' ? 'On Hold' : 'Status Changed';
        oldValue=summary.status;newValue=target;
  return {eventType,oldValue,newValue};
}
function handler(action) {
  return async (req,res) => {
    let c;
    const notify = new Set();
    try {
      if (![1,2,3].includes(Number(req.user.role_id))) fail('Access denied.',403);
      if (action==='assign' && ![1,2].includes(Number(req.user.role_id))) fail('Only a manager or Super Admin can reassign.',403);
      await timeline.ensure(req.db);
      await require('./leadActivityEvents').prepare(req.db);
      await require('./salesWorkflow').ensure(req.db);
      c = await req.db.getConnection();
      await c.beginTransaction();
      const [rows] = await c.query('SELECT * FROM leads WHERE id=? AND is_deleted=0 FOR UPDATE',[req.params.id]);
      if (!rows.length || !await model.isLeadAccessibleByUser(req.params.id,req.user.role_id,req.user.id,c)) fail('Lead not found in your workspace.',404);
      const lead = rows[0];
      const summary = (await state.load(c,[lead])).get(Number(lead.id));
      const reason = String(req.body.reason || req.body.remark || '').trim();
      // A discussion note is optional for ordinary status changes and assignments.
      // Reasons are optional for every status and assignment action.
      if (reason.length>4000) fail('Reason must be 4,000 characters or less.');
      let eventType, oldValue, newValue, relatedType = null, relatedId = null;
      let eventDetails = {};
      if (action==='cancel') {
        const [surveys] = await c.query("SELECT * FROM site_surveys WHERE lead_id=? AND id=? AND status='scheduled' FOR UPDATE",[lead.id,req.body.survey_id]);
        if (!surveys.length) fail('This survey is no longer scheduled. Refresh the lead.',409);
        const survey = surveys[0];
        const [[engineer]]=await c.query('SELECT full_name FROM users WHERE id=?',[survey.assigned_engineer_id || 0]);
        eventDetails={engineer_id:survey.assigned_engineer_id,date:state.localAt(survey.scheduled_date,null),time:survey.scheduled_time,engineer_name:engineer?.full_name || 'Not recorded',reason};

        await c.query("UPDATE site_surveys SET status='cancelled',updated_at=CURRENT_TIMESTAMP WHERE id=?",[survey.id]);
        // Side statuses remain explicit; an active scheduled lead returns to Qualified.
        const next = ['On Hold','Lost','Invalid','Quotation Sent','Negotiation','Won'].includes(summary.status) ? summary.status : 'Qualified';
        await c.query('UPDATE leads SET status=?,site_visit_date=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?',[next,lead.id]);
        eventType='Survey Cancelled';oldValue=summary.status;newValue=next;relatedType='survey';relatedId=survey.id;
        if (survey.assigned_engineer_id) notify.add(survey.assigned_engineer_id);
      } else if (action==='assign') {
        const assigned = Number(req.body.assigned_to);
        if (!Number.isInteger(assigned) || assigned<=0) fail('Choose an active salesperson.');
        const [users] = await c.query("SELECT id,manager_id FROM users WHERE id=? AND role_id=3 AND is_deleted=0 AND LOWER(status)='active'",[assigned]);
        if (!users.length) fail('Choose an active salesperson.');
        if (Number(req.user.role_id)===2 && Number(users[0].manager_id)!==Number(req.user.id)) fail('Choose a salesperson from your own team.',403);
        if (Number(lead.assigned_to)===assigned) fail('This salesperson already owns the lead.');
        await c.query('UPDATE leads SET assigned_to=?,assigned_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?',[assigned,req.user.id,lead.id]);
        await c.query('INSERT INTO lead_assignments (lead_id,assigned_to,assigned_by) VALUES (?,?,?)',[lead.id,assigned,req.user.id]);
        const [[toUser]]=await c.query('SELECT full_name FROM users WHERE id=?',[assigned]);
        const [[fromUser]]=await c.query('SELECT full_name FROM users WHERE id=?',[lead.assigned_to || 0]);
        eventDetails={assigned_to:assigned,assigned_to_name:toUser?.full_name || '',previous_assigned_to:lead.assigned_to || null,previous_assigned_name:fromUser?.full_name || ''};
        eventType=lead.assigned_to?'Lead Reassigned':'Lead Assigned';oldValue=lead.assigned_to?String(lead.assigned_to):null;newValue=String(assigned);
        notify.add(assigned);
      } else {
        ({eventType,oldValue,newValue}=await applyStatus(c,lead,summary,req.body,reason));
      }
      // Schema is ensured before the transaction; retain the event atomically with the action.
      await c.query(`INSERT INTO lead_activity_logs (lead_id,action_type,old_value,new_value,remark,performed_by,related_type,related_id,metadata)
        VALUES (?,?,?,?,?,?,?,?,?)`,[lead.id,eventType,oldValue,newValue,reason,req.user.id,relatedType,relatedId,JSON.stringify({...eventDetails,reason,confirmed_contradiction:req.body.confirm_contradiction===true,revisit_date:req.body.revisit_date || null,revisit_time:req.body.revisit_time || null})]);
      if (lead.assigned_to) notify.add(lead.assigned_to);
      const [owners] = await c.query('SELECT manager_id FROM users WHERE id=?',[lead.assigned_to || 0]);
      if (owners[0]?.manager_id) notify.add(owners[0].manager_id);
      await require('./leadActivityEvents').enqueue(c,{key:'notice:'+require('crypto').randomUUID(),leadId:lead.id,type:eventType,actorId:req.user.id,skipTimeline:true,relatedType,relatedId,text:`${lead.lead_code}: ${reason}`,engineerIds:[...notify]});
      await c.commit();c.release();c=null;
      if(req.body.revisit_date) await require('./followupMail').safeEnqueue(req.db,lead.id);
      await require('./leadActivityEvents').drain(req.db,[lead.id]).catch(error=>console.error('Lead notification deferred:',error.code || error.name));
      return res.json({success:true,message:eventType+' successfully.'});
    } catch (error) {
      if (c) { await c.rollback();c.release(); }
      if (!error.status) console.error('Lead action failed:',error.code || error.name);
      return res.status(error.status || 500).json({success:false,message:error.status?error.message:'Could not save the lead action.',code:error.code==='STATUS_CONTRADICTION'?error.code:undefined,conflict_activity_id:error.conflict_activity_id});
    }
  };
}
module.exports={handler,guardQuote,quoteReason,applyStatus};
