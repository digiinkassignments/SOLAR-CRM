const { randomUUID, createHash } = require('crypto');
const scope = require('../utils/managerScope');
const store = require('./crmAssistantStore');
const model = require('../models/leadModel');
const fail = (message, status=400) => { throw Object.assign(new Error(message), { status }); };
const clean = (v, max=255) => String(v || '').trim().slice(0,max);
const dateOK = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && Number.isFinite(Date.parse(v+'T00:00:00Z')) && new Date(v+'T00:00:00Z').toISOString().slice(0,10) === v;
function leadScope(user, alias='l') {
  if (Number(user.role_id)===1) return '1=1';
  if (Number(user.role_id)===2) return scope.leadFor(user.id,alias);
  if (Number(user.role_id)===3) return `(${alias}.assigned_to=${Number(user.id)} OR ${alias}.created_by=${Number(user.id)})`;
  fail('Assistant is available to sales roles only.',403);
}
function range(from,to, fallback='month') {
  const today = require('./salesWorkflow').localClock('Asia/Kolkata').date;
  from = from || (fallback==='today' ? today : today.slice(0,7)+'-01'); to = to || today;
  if (!dateOK(from) || !dateOK(to) || from>to || (Date.parse(to)-Date.parse(from))/86400000>366) fail('Choose a valid date range of up to one year.');
  return { from,to };
}
async function leads(db,user,query='') {
  const q = clean(query,150), args=[]; let where='';
  if (q) { where=' AND (l.customer_name LIKE ? OR l.mobile_number LIKE ? OR l.lead_code=? OR l.id=?)'; const like='%'+q.replace(/[\\%_]/g,'\\$&')+'%'; args.push(like,like,q,/^\d+$/.test(q)?Number(q):0); }
  const [rows]=await db.query(`SELECT l.id,l.lead_code,l.customer_name,l.status,l.assigned_to,u.full_name AS assigned_to_name,DATE_FORMAT(l.next_follow_up_date,'%Y-%m-%d') AS next_follow_up_date,l.next_follow_up_time,l.next_action
    FROM leads l LEFT JOIN users u ON u.id=l.assigned_to WHERE l.is_deleted=0 AND ${leadScope(user)}${where} ORDER BY l.id DESC LIMIT 11`,args);
  return { rows:rows.slice(0,10), more:rows.length>10 };
}
async function team(db,user,query='') {
  if (![1,2].includes(Number(user.role_id))) return [];
  const args=[];let where='';
  if (Number(user.role_id)===2) { where+=' AND manager_id=?';args.push(user.id); }
  if (clean(query)) { where+=' AND (full_name LIKE ? OR id=?)';args.push('%'+clean(query).replace(/[\\%_]/g,'\\$&')+'%',/^\d+$/.test(query)?Number(query):0); }
  const [rows]=await db.query("SELECT id,full_name FROM users WHERE role_id=3 AND is_deleted=0 AND LOWER(status)='active'"+where+' ORDER BY full_name LIMIT 30',args);
  return rows;
}
async function followups(db,user,from,to) {
  const r=range(from,to,'today');
  const where=`l.is_deleted=0 AND ${leadScope(user)} AND l.status NOT IN ('Won','Lost','Invalid') AND l.next_follow_up_date>=? AND l.next_follow_up_date<DATE_ADD(?,INTERVAL 1 DAY)`;
  const [rows]=await db.query(`SELECT l.id,l.lead_code,l.customer_name,DATE_FORMAT(l.next_follow_up_date,'%Y-%m-%d') AS date,l.next_follow_up_time AS time,l.next_action,u.full_name AS assigned_to_name FROM leads l LEFT JOIN users u ON u.id=l.assigned_to WHERE ${where} ORDER BY l.next_follow_up_date,l.next_follow_up_time LIMIT 30`,[r.from,r.to]);
  const [[count]]=await db.query(`SELECT COUNT(*) count FROM leads l WHERE ${where}`,[r.from,r.to]);
  return { ...r,rows,total:Number(count.count),limit:30 };
}
async function sales(db,user,basis,from,to,ownerId,groupBy) {
  if (![1,2].includes(Number(user.role_id))) fail('Sales reports are restricted to Admin and Manager.',403);
  if (!['invoiced','receipts','accepted_quotations'].includes(basis)) return { kind:'basis',text:'Which sales measure would you like to view? Choose issued invoices, actual collections or accepted quotations.',from,to };
  const r=range(from,to), scoped=scope.facade(db,Number(user.role_id)===2?Number(user.id):0);
  const definitions={
    invoiced:{table:'invoices',alias:'i',date:'i.invoice_date',amount:'i.gross_total',where:"LOWER(i.status) IN ('issued','partially paid','paid','overdue')",label:'Issued invoice face value (GST included); credits/refunds not netted'},
    receipts:{table:'invoice_payments',alias:'p',date:'p.payment_date',amount:'p.amount',where:"LOWER(i.status) NOT IN ('draft','void','cancelled')",join:' JOIN invoices i ON i.id=p.invoice_id',label:'Recorded invoice payment receipts; customer opening balances/refunds excluded'},
    accepted_quotations:{table:'quotations',alias:'i',date:'i.created_at',amount:'i.total_amount',where:"i.status='Accepted'",label:'Currently accepted quotations grouped by creation date; not cash collected'}
  };const d=definitions[basis];
  // Optional soft-delete columns vary between tenant schema versions.
  const [cols]=await db.query('SHOW COLUMNS FROM '+(basis==='accepted_quotations'?'quotations':'invoices'));
  const deleted=cols.some(c=>c.Field==='is_deleted')?' AND COALESCE(i.is_deleted,0)=0':'';
  const ownership=ownerId?' AND (i.lead_id IN (SELECT ol.id FROM leads ol WHERE ol.assigned_to=?) OR i.customer_id IN (SELECT oc.id FROM customers oc WHERE oc.assigned_to=?))':'';
  const args=[r.from,r.to,...(ownerId?[Number(ownerId),Number(ownerId)]:[])];
  const where=`${d.where}${deleted}${scope.customerLinked(scoped,'i.lead_id','i.customer_id')} AND ${d.date}>=? AND ${d.date}<DATE_ADD(?,INTERVAL 1 DAY)${ownership}`;
  const fromSQL=`FROM ${d.table} ${d.alias}${d.join||''} WHERE ${where}`;
  const [[total]]=await db.query(`SELECT COUNT(*) records,COALESCE(SUM(${d.amount}),0) amount ${fromSQL}`,args);
  const groups={month:`DATE_FORMAT(${d.date},'%Y-%m')`,day:`DATE_FORMAT(${d.date},'%Y-%m-%d')`,status:'i.status',owner:"COALESCE((SELECT full_name FROM users WHERE id=COALESCE((SELECT assigned_to FROM leads WHERE id=i.lead_id),(SELECT assigned_to FROM customers WHERE id=i.customer_id))),'Unassigned')"};
  if(groupBy&&!groups[groupBy])fail('Choose month, day, owner or status grouping.');
  const group=groups[groupBy||'month'];
  const [rows]=await db.query(`SELECT ${group} period,COALESCE(SUM(${d.amount}),0) amount ${fromSQL} GROUP BY period ORDER BY period LIMIT 40`,args);
  return {kind:'report',basis,label:d.label,...r,group_by:groupBy||'month',owner_id:ownerId||null,attribution:ownerId||groupBy==='owner'?'Current record owner; not historical salesperson attribution':null,amount:String(total.amount),records:Number(total.records),rows,scope:Number(user.role_id)===1?'Company records':'Your team/customer scope',generated_at:new Date().toISOString()};
}
const snapshot = lead => createHash('sha256').update(JSON.stringify([lead.id,lead.assigned_to,lead.status,String(lead.updated_at),String(lead.next_follow_up_date),lead.next_follow_up_time,lead.next_action])).digest('hex');
async function checkedLead(db,user,id,lock=false) {
  if (!Number.isSafeInteger(Number(id)) || Number(id)<1) fail('Select a lead.');
  const [[lead]]=await db.query(`SELECT l.* FROM leads l WHERE l.id=? AND l.is_deleted=0 AND ${leadScope(user)}${lock?' FOR UPDATE':''}`,[id]);
  if (!lead) fail('Lead not found in your workspace.',404);
  return lead;
}
async function checkedEmployee(db,user,id) {
  if (![1,2].includes(Number(user.role_id))) fail('Only Admin/Manager can assign leads.',403);
  const [[employee]]=await db.query("SELECT id,full_name,manager_id FROM users WHERE id=? AND role_id=3 AND is_deleted=0 AND LOWER(status)='active'",[id]);
  if (!employee || Number(user.role_id)===2 && Number(employee.manager_id)!==Number(user.id)) fail('Choose an active salesperson from your allowed team.',403);
  return employee;
}
function followupInput(body) {
  const date=clean(body.date),time=clean(body.time),next_action=clean(body.next_action),note=clean(body.note,1000);
  if (!dateOK(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !next_action) fail('Follow-up needs an exact date, time (IST) and next action.');
  if (Date.parse(date+'T'+time+':00+05:30')<=Date.now()) fail('Choose a future follow-up date and time (IST).');
  return {date,time,next_action,note};
}
async function preview(req,body) {
  if(body.type==='create_lead')return require('./crmAssistantCreate').preview(req,body);
  if (!['assign','followup','status','remark'].includes(body.type)) fail('Unsupported action.');
  const lead=await checkedLead(req.db,req.user,body.lead_id),payload={type:body.type,lead_id:lead.id,snapshot:snapshot(lead)};
  let text;
  if (body.type==='assign') {
    const employee=await checkedEmployee(req.db,req.user,body.employee_id);
    if (Number(lead.assigned_to)===Number(employee.id)) fail('This salesperson already owns the lead.');
    payload.employee_id=employee.id;payload.employee_name=employee.full_name;
    text=`${lead.lead_code} · ${lead.customer_name} → ${employee.full_name}`;
  } else if(body.type==='status') {
    await require('./leadActivityTimeline').ensure(req.db);
    const state=require('./leadStateSummary'),summary=(await state.load(req.db,[lead])).get(Number(lead.id));
    payload.status=state.canonical(clean(body.status));payload.note=clean(body.note,1500);payload.date=clean(body.date);payload.time=clean(body.time);
    await require('./leadStatusActions').applyStatus(req.db,lead,summary,{status:payload.status,revisit_date:payload.date,revisit_time:payload.time},payload.note,true);
    text=`${lead.lead_code}: change status from ${summary.status} to ${payload.status}${payload.status==='On Hold'?' (revisit '+payload.date+' '+payload.time+' IST)':''}`;
  } else if(body.type==='remark') {
    payload.note=clean(body.note,1500);if(!payload.note)fail('Enter the internal note to add.');
    text=`${lead.lead_code}: add an internal note`;
  } else {
    if (['Won','Lost','Invalid'].includes(lead.status)) fail('Reopen this lead in the CRM before scheduling a follow-up.',409);
    Object.assign(payload,followupInput(body));
    text=`${lead.lead_code} · ${lead.customer_name}: ${payload.next_action} on ${payload.date} at ${payload.time} IST`;
  }
  const id=randomUUID(),expires=Date.now()+600000;
  await req.db.query('INSERT INTO crm_ai_actions(id,actor_id,tenant_key,payload,expires_ms) VALUES (?,?,?,?,?)',[id,req.user.id,store.tenant(req),JSON.stringify(payload),expires]);
  return {id,text,type:body.type,expires_ms:expires,lead_id:lead.id,note:payload.note||null};
}
async function confirm(req,id) {
  if (!/^[a-f0-9-]{36}$/.test(id||'')) fail('Invalid action confirmation.');
  const [[candidate]]=await req.db.query('SELECT payload FROM crm_ai_actions WHERE id=? AND actor_id=? AND tenant_key=?',[id,req.user.id,store.tenant(req)]);
  const proposed=candidate&&(typeof candidate.payload==='string'?JSON.parse(candidate.payload):candidate.payload);
  if(proposed?.type==='create_lead')return require('./crmAssistantCreate').confirm(req,id);
  await require('./leadActivityTimeline').ensure(req.db);
  await require('./leadActivityEvents').prepare(req.db);
  await require('./salesWorkflow').ensure(req.db);
  const c=await req.db.getConnection();let result,p;
  try {
    await c.beginTransaction();
    const [[row]]=await c.query('SELECT * FROM crm_ai_actions WHERE id=? AND actor_id=? AND tenant_key=? FOR UPDATE',[id,req.user.id,store.tenant(req)]);
    if (!row) fail('Action not found.',404);
    if (row.completed_at) { await c.commit(); return typeof row.result_json==='string'?JSON.parse(row.result_json):row.result_json; }
    if (Number(row.expires_ms)<Date.now()) fail('Preview expired. Prepare the action again.',409);
    p=typeof row.payload==='string'?JSON.parse(row.payload):row.payload;
    const lead=await checkedLead(c,req.user,p.lead_id,true);
    if (snapshot(lead)!==p.snapshot) fail('Lead changed after the preview. Refresh and prepare again.',409);
    if (p.type==='assign') {
      const employee=await checkedEmployee(c,req.user,p.employee_id);
      await c.query('UPDATE leads SET assigned_to=?,assigned_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?',[employee.id,req.user.id,lead.id]);
      await c.query('INSERT INTO lead_assignments(lead_id,assigned_to,assigned_by) VALUES (?,?,?)',[lead.id,employee.id,req.user.id]);
      const type=lead.assigned_to?'Lead Reassigned':'Lead Assigned';
      await c.query('INSERT INTO lead_activity_logs(lead_id,action_type,old_value,new_value,remark,performed_by,metadata) VALUES (?,?,?,?,?,?,?)',[lead.id,type,lead.assigned_to?String(lead.assigned_to):null,String(employee.id),'Confirmed through CRM AI assistant',req.user.id,JSON.stringify({assigned_to:employee.id,assigned_to_name:employee.full_name,previous_assigned_to:lead.assigned_to||null,origin:'crm_assistant',action_id:id})]);
      await require('./leadActivityEvents').enqueue(c,{key:'assistant:'+id,leadId:lead.id,type,actorId:req.user.id,skipTimeline:true,text:`${lead.lead_code}: assigned through CRM assistant.`,engineerIds:[employee.id]});
      result={text:`${lead.lead_code} assigned to ${employee.full_name}.`,lead_id:lead.id};
    } else if (p.type==='status'||p.type==='remark') {
      let change={eventType:'Manual Remark',oldValue:null,newValue:null};
      if(p.type==='status'){
        const summary=(await require('./leadStateSummary').load(c,[lead])).get(Number(lead.id));
        change=await require('./leadStatusActions').applyStatus(c,lead,summary,{status:p.status,revisit_date:p.date,revisit_time:p.time},p.note);
      }
      await c.query('INSERT INTO lead_activity_logs(lead_id,action_type,old_value,new_value,remark,performed_by,metadata) VALUES (?,?,?,?,?,?,?)',[lead.id,change.eventType,change.oldValue,change.newValue,p.note||null,req.user.id,JSON.stringify({origin:'crm_assistant',action_id:id,revisit_date:p.date||null,revisit_time:p.time||null})]);
      await require('./leadActivityEvents').enqueue(c,{key:'assistant:'+id,leadId:lead.id,type:change.eventType,actorId:req.user.id,skipTimeline:true,text:`${lead.lead_code}: ${p.type==='status'?'status changed to '+p.status:'internal note added'}`});
      result={text:p.type==='status'?`${lead.lead_code}: status changed to ${p.status}.`:`${lead.lead_code}: internal note added.`,lead_id:lead.id};
    } else if (p.type==='followup') {
      const task=followupInput(p);
      if (['Won','Lost','Invalid'].includes(lead.status)) fail('Lead is closed. Open its CRM page.',409);
      await model.addFollowup(lead.id,{note:task.note||task.next_action,followup_type:'Note',follow_up_date:task.date,next_follow_up_time:task.time,next_action:task.next_action},req.user.id,c);
      result={text:`${lead.lead_code}: follow-up scheduled for ${task.date}, ${task.time} IST.`,lead_id:lead.id};
    } else fail('Unsupported action.');
    await c.query('UPDATE crm_ai_actions SET result_json=?,completed_at=NOW() WHERE id=?',[JSON.stringify(result),id]);
    await c.commit();
  } catch(e) { await c.rollback();throw e; } finally { c.release(); }
  if (p.type==='followup'||p.type==='status'&&p.status==='On Hold') await require('./followupMail').safeEnqueue(req.db,p.lead_id);
  await require('./leadActivityEvents').drain(req.db,[p.lead_id]).catch(e=>console.error('Assistant notice deferred:',e.code||e.name));
  return result;
}
module.exports={leads,team,followups,sales,preview,confirm,leadScope,range,snapshot,followupInput};
