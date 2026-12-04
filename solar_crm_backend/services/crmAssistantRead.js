const tools=require('./crmAssistantTools'),scope=require('../utils/managerScope');
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
// The model chooses fields from this registry; it never supplies identifiers or SQL.
const catalog={
 leads:{table:'leads',name:'customer_name',code:'lead_code',status:'status',owner:'assigned_to',fields:['id','lead_code','customer_name','status','source','city','assigned_to','created_at','next_action','next_follow_up_date','next_follow_up_time']},
 customers:{table:'customers',name:'customer_name',code:'customer_code',status:'status',owner:'assigned_to',fields:['id','customer_code','customer_name','status','city','assigned_to','created_at']},
 projects:{table:'projects',name:'customer_name',code:'project_number',status:'stage',owner:'assigned_to',fields:['id','project_number','customer_name','stage','city','system_capacity_kw','payment_status','assigned_to','created_at']},
 quotations:{table:'quotations',name:'customer_name',code:'quotation_number',status:'status',fields:['id','quotation_number','customer_name','status','total_amount','created_at','lead_id','customer_id']},
 invoices:{table:'invoices',name:'customer_name',code:'invoice_number',status:'status',fields:['id','invoice_number','customer_name','status','gross_total','invoice_date','created_at','lead_id','customer_id']},
 surveys:{table:'site_surveys',code:'id',status:'status',owner:'assigned_engineer_id',fields:['id','lead_id','status','scheduled_date','scheduled_time','assigned_engineer_id','created_at']},
 loans:{table:'solar_loans',name:'customer_name',code:'portal_application_no',status:'loan_stage',fields:['id','lead_id','customer_id','customer_name','loan_stage','side_status','bank_name','loan_amount_applied','sanctioned_amount','disbursed_amount','created_at']},
 subsidies:{table:'subsidy_applications',code:'application_number',status:'portal_status',fields:['id','lead_id','customer_id','application_number','portal_status','scheme_name','subsidy_amount','created_at']},
 stock:{table:'stock_items',name:'name',code:'item_code',fields:['id','item_code','name','brand','unit','current_stock','reserved_stock','available_stock','min_stock_level','is_active','created_at']}
};
function customerScope(user,a='c'){
 if(Number(user.role_id)===1)return '1=1';
 if(Number(user.role_id)===2)return scope.customerFor(user.id,a);
 return `(${a}.assigned_to=${Number(user.id)} OR ${a}.lead_id IN (SELECT l.id FROM leads l WHERE l.is_deleted=0 AND ${tools.leadScope(user)}))`;
}
function recordScope(user,module,columns){
 const d=catalog[module];if(!d)fail('Unsupported CRM module.');
 const role=Number(user.role_id);if(![1,2,3].includes(role))fail('Access denied.',403);
 if(module==='stock'){if(role===3)fail('Inventory access is limited to Admin and Manager.',403);return '1=1';}
 if(module==='projects'&&role===3)fail('Open the permitted project workspace through your manager.',403);
 if(module==='leads')return tools.leadScope(user,'r');
 if(module==='customers')return customerScope(user,'r');
 if(role===1)return '1=1';
 const clauses=[];
 if(columns.has('lead_id'))clauses.push(`r.lead_id IN (SELECT l.id FROM leads l WHERE l.is_deleted=0 AND ${tools.leadScope(user)})`);
 if(columns.has('customer_id'))clauses.push(`r.customer_id IN (SELECT c.id FROM customers c WHERE ${customerScope(user)})`);
 // Scope is derived from linked customer/lead, not from a guessed project owner.
 return clauses.length?'('+clauses.join(' OR ')+')':'0=1';
}
async function query(req,plan){
 const d=catalog[plan.module];if(!d)fail('Choose a supported CRM module.');
 plan={...plan,operation:plan.operation||'list'};
 if(!['list','count','breakdown'].includes(plan.operation||'list'))fail('Unsupported CRM report operation.');
 let cols;try{[cols]=await req.db.query('SHOW COLUMNS FROM '+d.table)}catch(e){if(e.code==='ER_NO_SUCH_TABLE')return {kind:'text',text:'This module has not been configured for your company.'};throw e}
 const columns=new Set(cols.map(c=>c.Field)),where=[recordScope(req.user,plan.module,columns)],args=[];
 if(columns.has('is_deleted'))where.push('COALESCE(r.is_deleted,0)=0');
 if(plan.status){if(!columns.has(d.status))fail('This module has no status filter.');where.push(`r.${d.status}=?`);args.push(String(plan.status).slice(0,100));}
 const q=String(plan.query||'').trim().slice(0,150);
 if(q){const fields=[d.name,d.code].filter(x=>x&&columns.has(x));where.push('('+['r.id=?',...fields.map(x=>`r.${x} LIKE ?`)].join(' OR ')+')');args.push(/^\d+$/.test(q)?Number(q):0,...fields.map(()=>'%'+q.replace(/[\\%_]/g,'\\$&')+'%'));}
 let period=null;
 if(plan.from||plan.to||plan.operation!=='list'){
  period=tools.range(plan.from,plan.to);if(!columns.has('created_at'))fail('Date reporting is unavailable for this module.');
  where.push('r.created_at>=? AND r.created_at<DATE_ADD(?,INTERVAL 1 DAY)');args.push(period.from,period.to);
 }
 if(plan.employee_query){const owner=await resolveOwner(req,plan.employee_query);if(owner.kind)return owner;if(!columns.has(d.owner))fail('Use sales/performance analysis to filter financial records by owner.');where.push(`r.${d.owner}=?`);args.push(owner.id);}
 const sqlFrom=`FROM ${d.table} r WHERE ${where.join(' AND ')}`;
 const [[n]]=await req.db.query('SELECT COUNT(*) total '+sqlFrom,args);
 const base={module:plan.module,period,total:Number(n.total),date_basis:'Record creation date',generated_at:new Date().toISOString(),scope:Number(req.user.role_id)===1?'Company records':'Your permitted records'};
 if(plan.operation==='count')return {kind:'aggregate',...base,text:`${plan.module}: ${n.total} matching records.`,rows:[{label:'Records',value:Number(n.total)}],unit:'count'};
 if(plan.operation==='breakdown'){
  const groups={status:columns.has(d.status)?`COALESCE(r.${d.status},'Not recorded')`:null,owner:columns.has(d.owner)?`COALESCE((SELECT full_name FROM users WHERE id=r.${d.owner}),'Unassigned')`:null,city:columns.has('city')?"COALESCE(NULLIF(r.city,''),'Not recorded')":null,source:columns.has('source')?"COALESCE(NULLIF(r.source,''),'Not recorded')":columns.has('lead_source')?"COALESCE(NULLIF(r.lead_source,''),'Not recorded')":null,day:"DATE_FORMAT(r.created_at,'%Y-%m-%d')",month:"DATE_FORMAT(r.created_at,'%Y-%m')"};
  const group=groups[plan.group_by||'status'];if(!group)fail('This grouping is unavailable for the selected CRM module.');
  const [rows]=await req.db.query(`SELECT ${group} label,COUNT(*) value ${sqlFrom} GROUP BY label ORDER BY ${['day','month'].includes(plan.group_by)?'label':'value DESC'} LIMIT 40`,args);
  return {kind:'aggregate',...base,text:`${plan.module} grouped by ${plan.group_by||'status'}`,rows,unit:'count',truncated:rows.length===40,chart:plan.chart||'bar'};
 }
 const fields=d.fields.filter(f=>columns.has(f));const [rows]=await req.db.query(`SELECT ${fields.map(f=>'r.'+f).join(',')} ${sqlFrom} ORDER BY r.id DESC LIMIT 20`,args);
 return {kind:'records',...base,text:`${plan.module}: ${n.total} matching records. Showing the latest ${rows.length}.`,rows,fields};
}
async function resolveOwner(req,text){
 if(['me','myself','self'].includes(String(text).toLowerCase()))return {id:Number(req.user.id),full_name:req.user.full_name};
 const matches=await tools.team(req.db,req.user,text);
 if(matches.length!==1)return {kind:'team',text:matches.length?'More than one salesperson matches. Please use the exact name or employee ID.':'No active salesperson matches within your access.',rows:matches};
 return matches[0];
}
async function detail(req,query){
 const result=await tools.leads(req.db,req.user,query);if(result.rows.length!==1)return {kind:'leads',text:'Please specify one exact lead name or LD code.',...result};
 const lead=result.rows[0];const [[record]]=await req.db.query('SELECT * FROM leads WHERE id=?',[lead.id]);
 const state=(await require('./leadStateSummary').load(req.db,[record])).get(Number(lead.id));
 const [history]=await req.db.query('SELECT action_type,old_value,new_value,LEFT(remark,500) remark,created_at FROM lead_activity_logs WHERE lead_id=? AND is_deleted=0 ORDER BY id DESC LIMIT 12',[lead.id]);
 return {kind:'lead_detail',text:`${lead.lead_code}: ${lead.customer_name}`,lead_id:lead.id,lead:{...lead,effective_status:state.status,next_step:state.next_step,quotation:state.linked_quotation?{number:state.linked_quotation.quotation_number,status:state.linked_quotation.status,amount:state.linked_quotation.total_amount}:null,project:state.linked_project?.project_number||null},history,partial_history:true};
}
async function performance(req,plan){
 if(![1,2].includes(Number(req.user.role_id)))fail('Team performance is available to Admin and Manager.',403);
 let owner=null;if(plan.employee_query){owner=await resolveOwner(req,plan.employee_query);if(owner.kind)return owner;}
 const period=tools.range(plan.from,plan.to),filter=owner?' AND l.assigned_to=?':'',args=[period.from,period.to,...(owner?[owner.id]:[])];
 const [pipeline]=await req.db.query(`SELECT l.status label,COUNT(*) value FROM leads l WHERE l.is_deleted=0 AND ${tools.leadScope(req.user)} AND l.created_at>=? AND l.created_at<DATE_ADD(?,INTERVAL 1 DAY)${filter} GROUP BY l.status ORDER BY value DESC`,args);
 const [[followups]]=await req.db.query(`SELECT COUNT(*) total FROM leads l WHERE l.is_deleted=0 AND ${tools.leadScope(req.user)} AND l.next_follow_up_date<? AND l.status NOT IN ('Won','Lost','Invalid')${filter}`,[require('./salesWorkflow').localClock('Asia/Kolkata').date,...(owner?[owner.id]:[])]);
 const financial={};for(const basis of ['invoiced','receipts','accepted_quotations'])financial[basis]=await tools.sales(req.db,req.user,basis,period.from,period.to,owner?.id,plan.group_by);
 const lead_count=pipeline.reduce((n,r)=>n+Number(r.value),0),won_leads=pipeline.filter(r=>r.label==='Won').reduce((n,r)=>n+Number(r.value),0);
 return {kind:'performance',lead_count,won_leads,conversion_rate:lead_count?Number((won_leads/lead_count*100).toFixed(2)):0,text:owner?`${owner.full_name}: CRM performance`:'Team CRM performance',owner,period,pipeline,overdue_followups:Number(followups.total),financial,chart:plan.chart||'bar',attribution:'Current record ownership; not historical salesperson attribution. Pipeline counts use lead creation dates; overdue count is current. Financial reports use their labelled date/basis.',generated_at:new Date().toISOString()};
}
module.exports={query,detail,performance,resolveOwner,recordScope,catalog};
