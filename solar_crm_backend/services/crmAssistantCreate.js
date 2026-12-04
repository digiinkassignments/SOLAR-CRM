const duplicates=require('./duplicateRecords'),store=require('./crmAssistantStore');
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const text=(v,max)=>String(v||'').trim().slice(0,max);
async function input(req,body,db=req.db){
 if(![1,2,3].includes(Number(req.user.role_id)))fail('Lead creation is not available for this role.',403);
 const name=text(body.customer_name,150);if(!name)fail('Enter the new lead name.');
 const mobile_number=duplicates.normalize(body.mobile_number);
 const email=text(body.email,150);if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('Enter a valid email address, or leave it blank.');
 const payload={customer_name:name,mobile_number,email:email||null,city:text(body.city,100)||null,remark:text(body.note,1500)||null,status:'New Lead',interest_status:'Pending',lead_source:'Other',priority:'Medium',solar_requirement:'Residential',next_action:text(body.next_action,255),next_follow_up_date:text(body.date,10),next_follow_up_time:text(body.time,5)};
 const validation=require('./salesWorkflow').validTask(payload,'New Lead');if(validation)fail(validation);
 require('./crmAssistantTools').followupInput({date:payload.next_follow_up_date,time:payload.next_follow_up_time,next_action:payload.next_action});
 if(Number(req.user.role_id)===3){payload.assigned_to=Number(req.user.id);payload.assigned_by=Number(req.user.id);}
 else if(body.employee_id){const employee=await require('./crmAssistantTools').team(db,req.user,String(body.employee_id));if(!employee.some(e=>Number(e.id)===Number(body.employee_id)))fail('Choose an active salesperson from your allowed team.',403);payload.assigned_to=Number(body.employee_id);payload.assigned_by=Number(req.user.id);}
 else if(Number(req.user.role_id)===2)fail('Assign this lead to a salesperson in your team.');
 return payload;
}
async function noDuplicates(db,payload,user){
 try{await duplicates.check(db,payload,user,'lead');}catch(e){if(e.code==='DUPLICATE_RECORD')fail('This phone number already exists in the CRM. Use the duplicate review in Add Lead to inspect the existing record.',409);throw e;}
}
async function preview(req,body){
 const payload=await input(req,body);await noDuplicates(req.db,payload,req.user);
 const id=require('crypto').randomUUID(),expires=Date.now()+600000;
 await req.db.query('INSERT INTO crm_ai_actions(id,actor_id,tenant_key,payload,expires_ms) VALUES (?,?,?,?,?)',[id,req.user.id,store.tenant(req),JSON.stringify({type:'create_lead',fields:payload}),expires]);
 return {kind:'preview',type:'create_lead',id,expires_ms:expires,text:`Create new lead: ${payload.customer_name}`,fields:payload,note:payload.remark};
}
async function confirm(req,id){
 const [[first]]=await req.db.query('SELECT * FROM crm_ai_actions WHERE id=? AND actor_id=? AND tenant_key=?',[id,req.user.id,store.tenant(req)]);
 if(!first)fail('Action not found.',404);
 if(first.completed_at)return typeof first.result_json==='string'?JSON.parse(first.result_json):first.result_json;
 const p=typeof first.payload==='string'?JSON.parse(first.payload):first.payload;if(p.type!=='create_lead')fail('Invalid create action.');
 await require('../models/leadModel').ensureLeadEventColumns(req.db);await require('./salesWorkflow').ensure(req.db);await require('./leadActivityTimeline').ensure(req.db);await require('./leadActivityEvents').prepare(req.db);
 let createdNow=false;
 const result=await duplicates.locked(req.db,{...p.fields},connection=>duplicates.transaction(connection,async()=>{
  const [[row]]=await connection.query('SELECT * FROM crm_ai_actions WHERE id=? AND actor_id=? AND tenant_key=? FOR UPDATE',[id,req.user.id,store.tenant(req)]);
  if(!row)fail('Action not found.',404);
  if(row.completed_at)return typeof row.result_json==='string'?JSON.parse(row.result_json):row.result_json;
  if(Number(row.expires_ms)<Date.now())fail('Preview expired. Review the new lead again.',409);
  const stored=typeof row.payload==='string'?JSON.parse(row.payload):row.payload,f=stored.fields;
  const payload=await input(req,{...f,date:f.next_follow_up_date,time:f.next_follow_up_time,note:f.remark,employee_id:f.assigned_to},connection);
  await noDuplicates(connection,payload,req.user);
  // Hide pool leasing from transaction helpers so they never run schema DDL here.
  const tx=new Proxy(connection,{get(target,key){if(key==='getConnection')return undefined;const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;}});
  const created=await require('../models/leadModel').createLead(payload,req.user.id,tx);
  await connection.query('UPDATE lead_activity_logs SET metadata=JSON_SET(COALESCE(metadata,JSON_OBJECT()),\'$.origin\',\'crm_assistant\',\'$.action_id\',?) WHERE lead_id=? AND action_type=\'Lead Created\'',[id,created.id]);
  const [admins]=await connection.query("SELECT id FROM users WHERE role_id=1 AND is_deleted=0 AND LOWER(status)='active'");
  await require('./leadActivityEvents').enqueue(tx,{key:'assistant:'+id,leadId:created.id,type:'Lead Created',actorId:req.user.id,engineerIds:admins.map(u=>u.id),skipTimeline:true,text:`${created.lead_code}: new lead created through CRM AI assistant.`});
  const done={text:`${created.lead_code}: ${payload.customer_name} created successfully.`,lead_id:created.id,lead_code:created.lead_code};
  await connection.query('UPDATE crm_ai_actions SET result_json=?,completed_at=NOW() WHERE id=?',[JSON.stringify(done),id]);createdNow=true;return done;
 }));
 if(createdNow)await require('./followupMail').safeEnqueue(req.db,result.lead_id);
 await require('./leadActivityEvents').drain(req.db,[result.lead_id]).catch(e=>console.error('Assistant create notice deferred:',e.code||e.name));
 return result;
}
async function create(req,body){
 const id=String(body.request_id||'');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))fail('Invalid lead request. Please reopen the assistant.');
 const [[existing]]=await req.db.query('SELECT id FROM crm_ai_actions WHERE id=? AND actor_id=? AND tenant_key=?',[id,req.user.id,store.tenant(req)]);
 if(!existing){
  const payload=await input(req,body);await noDuplicates(req.db,payload,req.user);
  try{await req.db.query('INSERT INTO crm_ai_actions(id,actor_id,tenant_key,payload,expires_ms) VALUES (?,?,?,?,?)',[id,req.user.id,store.tenant(req),JSON.stringify({type:'create_lead',fields:payload}),Date.now()+600000]);}
  catch(e){if(e.code!=='ER_DUP_ENTRY')throw e;}
 }
 const result=await confirm(req,id);
 return {...result,kind:'done',text:`${result.lead_code}: Lead added. You can edit the remaining details.`};
}
module.exports={input,preview,confirm,create};
