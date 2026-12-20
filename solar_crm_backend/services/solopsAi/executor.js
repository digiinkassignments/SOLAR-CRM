'use strict';
const {randomUUID}=require('node:crypto');
const policy=require('./policy'),store=require('./store'),forms=require('./forms'),{registry}=require('./registry');
const transport=require('./transport');
async function resolve(req,name){
 if(!Object.hasOwn(registry,name))policy.fail('Unknown registered tool.');
 let tool={...registry[name],parameters:{...registry[name].parameters,properties:{...registry[name].parameters.properties}}};
 if(tool.pathForRole)tool.path=tool.pathForRole[policy.role(req)];
 if(!tool.path)policy.fail('No tool is available for this role.',403);
 if(['lead_create','lead_update'].includes(name)){
  const [rows]=await req.db.query('SELECT id,field_name,field_type,is_required,options FROM custom_fields WHERE is_active=1 ORDER BY sort_order,id LIMIT 100');
  const properties={},required=[];
  for(const row of rows){
   const s={type:row.field_type==='number'?'number':'string',description:row.field_name,...(row.field_type==='number'?{}:{maxLength:1000})};
   if(row.field_type==='date')s.pattern='^\\d{4}-\\d{2}-\\d{2}$';
   if(row.field_type==='dropdown'){
    let options;try{options=typeof row.options==='string'?JSON.parse(row.options):row.options;}catch{options=String(row.options||'').split(',').map(x=>x.trim());}
    if(Array.isArray(options)&&options.length)s.enum=options.map(String).slice(0,100);
   }
   properties[String(row.id)]=s;if(name==='lead_create'&&Number(row.is_required))required.push(String(row.id));
  }
  if(rows.length){tool.parameters.properties.custom_fields={type:'object',properties,required,additionalProperties:false};tool.body=[...tool.body,'custom_fields'];if(required.length)tool.parameters.required=[...tool.parameters.required,'custom_fields'];}
 }
 return tool;
}
function missingFields(tool,args,user){
 const missing=forms.fields(tool,args,user).filter(f=>f.name!=='custom_fields');
 for(const key of tool.parameters.properties.custom_fields?.required||[])if(args.custom_fields?.[key]===undefined||args.custom_fields?.[key]==='')missing.push({name:'custom_fields.'+key,label:tool.parameters.properties.custom_fields.properties[key].description,schema:tool.parameters.properties.custom_fields.properties[key]});
 return missing;
}
async function sourceSnapshot(req,tool,args,dispatch,signal){
 if(tool.snapshotWhen&&Object.entries(tool.snapshotWhen).some(([key,value])=>args[key]!==value))return null;
 if(tool.snapshots){
  const reader=await resolve(req,tool.snapshots);policy.authorise(req,reader,await store.config(req.db));const facts=[];
  if(!args.ids?.length)policy.fail('Select at least one record.');
  for(const id of args.ids)facts.push(await dispatch(req,reader,{id},signal));
  return {hash:policy.hash(facts),facts:policy.bounded(facts)};
 }
 if(!tool.snapshot)return null;
 const reader=await resolve(req,tool.snapshot);policy.authorise(req,reader,await store.config(req.db));
 const readArgs=tool.snapshotArguments?Object.fromEntries(Object.entries(tool.snapshotArguments).map(([key,input])=>[key,args[input]])):{id:args.id};
 Object.assign(readArgs,tool.snapshotFixedArguments||{});
 const facts=await dispatch(req,reader,readArgs,signal);
 if(tool.snapshotArguments){const identity=tool.snapshotIdentity?facts?.data?.[tool.snapshotIdentity]:facts?.data;if(!identity?.id||Number(identity.id)!==Number(args.id))policy.fail('The selected record does not match the current source. Refresh before continuing.',409);}
 return {hash:policy.hash(facts),facts:policy.redact(facts)};
}
async function snapshot(req,tool,args,dispatch,signal){
 const source=await sourceSnapshot(req,tool,args,dispatch,signal);
 const acceptance=await require('./acceptanceAccess').snapshot(req,tool,args),final=await require('./finalAccess').snapshot(req,tool,args);
 if(acceptance===null&&final===null)return source;
 const affected={...(acceptance!==null?{acceptance}:{}),...(final!==null?{final}:{} )};
 const facts=source?{source:source.facts,affected}:affected;
 return {hash:policy.hash(source?{source:source.hash,affected}:affected),facts:policy.redact(facts)};
}
async function recordAccess(req,tool,args){
 await require('./financeAccess')(req,tool,args);
 await require('./lifecycleAccess')(req,tool,args);
 await require('./acceptanceAccess')(req,tool,args);
 await require('./localRecordImports').access(req,tool,args);
 await require('./finalAccess')(req,tool,args);
 if(tool.name==='company_branding_save'){
  const [columns]=await req.db.query('SHOW COLUMNS FROM settings');const available=new Set(columns.map(column=>column.Field));
  if(Object.keys(args).some(key=>!available.has(key)))policy.fail('A requested company field is unavailable in this company database. Review company Settings before continuing.',409);
 }
 if(['lead_source_save','pipeline_option_save','custom_field_save'].includes(tool.name)&&['update','deactivate'].includes(args.operation)&&args.id){
  const table={lead_source_save:'custom_lead_sources',pipeline_option_save:'custom_lead_statuses',custom_field_save:'custom_fields'}[tool.name];
  const [[row]]=await req.db.query('SELECT id FROM `'+table+'` WHERE id=?',[args.id]);if(!row)policy.fail('The selected master option no longer exists. Refresh its list.',404);
 }
 if(tool.name.startsWith('purchase_order')&&policy.role(req)==='manager'){
  let projectId=args.project_id;
  if(args.id){const [[order]]=await req.db.query('SELECT project_id FROM purchase_orders WHERE id=? AND is_deleted=0',[args.id]);if(!order)policy.fail('Purchase order not found.',404);const linked=await require('../field/workflow').resource(req.db,'project',order.project_id,req.user,false);if(!linked)policy.fail('Purchase order not found in your accessible projects.',404);}
  if(projectId&&!await require('../field/workflow').resource(req.db,'project',projectId,req.user,false))policy.fail('Project not found in your accessible work.',404);
 }
 if(policy.role(req)==='engineer'&&tool.path.startsWith('/api/projects/')&&args.id){
  const row=await require('../field/workflow').resource(req.db,'project',args.id,req.user,false);
  if(!row)policy.fail('Project not found in your assigned work.',404);
 }
}
async function prepare(req,chat,name,raw,dispatch=transport.dispatch,signal){
 await store.conversation(req,chat);const tool=await resolve(req,name),cfg=await store.config(req.db);policy.authorise(req,tool,cfg);
 const args=forms.normalise(tool,raw);
 if(name==='company_branding_save'&&!Object.keys(args).length)policy.fail('Provide at least one public company contact or branding field to change.');
 await recordAccess(req,tool,args);
 if(tool.risk==='read'){
  const missing=missingFields(tool,args,req.user);if(missing.length)return {kind:'error',tool:name,message:'Please provide '+missing.map(f=>f.label).join(', ')+'. No operation was performed.',missing};policy.validate(tool.parameters,args);
  const actual=policy.bounded(await dispatch(req,tool,args,signal));await store.audit(req,chat,name,'read',{args});
  return {kind:'data',tool:name,data:actual,sample_limit:50};
 }
 if(name==='lead_create'&&Number(req.user.role_id)===3)delete args.assigned_to;
 const missing=missingFields(tool,args,req.user),id=randomUUID(),before=missing.length?null:await snapshot(req,tool,args,dispatch,signal);
 const payload={args,config_version:cfg.version,role:policy.role(req),...(policy.uuid(req.aiCorrelation)?{origin_run_id:req.aiCorrelation}:{})};
 await req.db.query('INSERT INTO solops_ai_actions(id,conversation_id,owner_id,tool_name,payload_json,payload_hash,snapshot_hash,state,expires_ms) VALUES(?,?,?,?,?,?,?,?,?)',[id,chat,req.user.id,name,JSON.stringify(payload),policy.hash(payload),before?.hash||null,missing.length?'draft':'pending',Date.now()+600000]);
 // One current conversational draft. Superseded previews cannot remain executable.
 await req.db.query("UPDATE solops_ai_actions SET state='cancelled' WHERE conversation_id=? AND owner_id=? AND id<>? AND state IN('draft','pending')",[chat,req.user.id,id]);
 await req.db.query("UPDATE solops_ai_conversations SET context_json=JSON_SET(context_json,'$.pending_action',?) WHERE id=? AND owner_id=?",[id,chat,req.user.id]);
 const result={kind:missing.length?'fields':'confirmation',id,payload_hash:policy.hash(payload),tool:name,fields:policy.redact(args),missing,expires_ms:Date.now()+600000,risk:tool.risk,attestation:!!tool.attestation,description:tool.description,...(before?{current:before.facts}:{})};
 await store.audit(req,chat,name,'prepared',{action:id,args},id);return result;
}
async function confirm(req,chat,id,payloadHash,attested,dispatch=transport.dispatch,signal){
 await store.conversation(req,chat);if(!policy.uuid(id))policy.fail('Invalid action.');
 const [[first]]=await req.db.query('SELECT * FROM solops_ai_actions WHERE id=? AND owner_id=? AND conversation_id=?',[id,req.user.id,chat]);
 if(!first)policy.fail('Action not found.',404);
 const tool=await resolve(req,first.tool_name),cfg=await store.config(req.db);policy.authorise(req,tool,cfg);
 const payload=store.parse(first.payload_json);
 if(payloadHash!==first.payload_hash||policy.hash(payload)!==first.payload_hash)policy.fail('Action preview does not match. Prepare again.',409);
 if(payload.config_version!==cfg.version||payload.role!==policy.role(req))policy.fail('Access or AI controls changed. Prepare the action again.',409);
 if(first.state==='done')return {kind:'already_executed',tool:tool.name,message:'This confirmation was already used. Review the original source record.'};
 if(first.state!=='pending'||Number(first.expires_ms)<Date.now())policy.fail('Action is expired, cancelled or already processing. Check its source record.',409);
 if(tool.attestation&&attested!==true)policy.fail('Confirm these facts were explicitly reported and verified by you. AI cannot certify physical work or money received.');
 policy.validate(tool.parameters,payload.args);
 await recordAccess(req,tool,payload.args);
 if(missingFields(tool,payload.args,req.user).length)policy.fail('Required fields changed. Prepare again.',409);
 const current=await snapshot(req,tool,payload.args,dispatch,signal);
 if((current?.hash||null)!==(first.snapshot_hash||null))policy.fail('The record changed after preview. Refresh and prepare again.',409);
 const [claim]=await req.db.query("UPDATE solops_ai_actions SET state='executing' WHERE id=? AND owner_id=? AND conversation_id=? AND state='pending' AND expires_ms>?",[id,req.user.id,chat,Date.now()]);
 if(!claim.affectedRows)policy.fail('This confirmation is already used or expired.',409);
 req.aiExecutionId=id;
 await store.audit(req,chat,tool.name,'executing',{args:payload.args,before:current?.facts||null},id);
 let result;
 try{
  const actual=policy.bounded(await dispatch(req,tool,payload.args,signal));
  const outcome=actual.data&&typeof actual.data==='object'?actual.data:actual;const partial=Number(outcome.failed)>0;
  let entity=actual;for(let depth=0;depth<3&&entity?.data&&!Array.isArray(entity.data);depth++)entity=entity.data;
  const recordId=entity?.id??payload.args.entryId??payload.args.logId??payload.args.visitId??payload.args.id;
  const navigation=['installation_log_update','service_visit_update'].includes(tool.name)?{tool:'project_get',id:payload.args.id}:null;
  result={kind:partial?'partial_success':'success',tool:tool.name,...(!partial&&(Number.isSafeInteger(recordId)||typeof recordId==='string')?{record_id:recordId}:{}),...(navigation?{navigation}:{}),data:actual,message:partial?`${Number(outcome.succeeded)||Number(outcome.imported)||0} succeeded; ${Number(outcome.failed)} failed. Review each result before continuing.`:'The CRM completed this operation.',action_id:id};
  await req.db.query("UPDATE solops_ai_actions SET state='done',result_json=? WHERE id=?",[JSON.stringify(result),id]);
  await store.audit(req,chat,tool.name,'success',{before:current?.facts||null,result:actual},id);
 }catch(e){
  // Never replay an interrupted/5xx business write. It may have committed before the transport failed.
  const definite=!!e.status&&e.status<500&&e.status!==408;
  result={kind:definite?'validation_error':'uncertain',tool:tool.name,message:definite?policy.redact(e.message):'Completion could not be verified. Check the source record before preparing another action.',action_id:id};
  await req.db.query('UPDATE solops_ai_actions SET state=?,result_json=? WHERE id=?',[definite?'rejected':'uncertain',JSON.stringify(result),id]);
  await store.audit(req,chat,tool.name,result.kind,{message:result.message},id);
 }
 return result;
}
async function publicAction(req,chat,id){
 const [[row]]=await req.db.query('SELECT * FROM solops_ai_actions WHERE id=? AND owner_id=? AND conversation_id=?',[id,req.user.id,chat]);if(!row)policy.fail('Draft not found.',404);
 const tool=await resolve(req,row.tool_name);policy.authorise(req,tool,await store.config(req.db));
 return {...row,payload:store.parse(row.payload_json)};
}
module.exports={resolve,missingFields,prepare,confirm,publicAction};
