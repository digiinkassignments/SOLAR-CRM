'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
module.exports=async function conversations(req,cases){
 const store=require('../../services/solopsAi/store'),agent=require('../../services/solopsAi/agent'),provider=require('../../services/solopsAi/provider'),executor=require('../../services/solopsAi/executor');
 const values=require('dotenv').parse(fs.readFileSync(path.resolve(__dirname,'../../.env')));for(const key of ['GEMINI_API_KEY','GEMINI_MODEL'])process.env[key]=values[key]||'';
 const [[actor]]=await req.db.query('SELECT id,full_name,email FROM users WHERE id=?',[req.user.id]);const reports=[];
 for(const scenario of cases){const chat=await store.create(req),events=[];let final,error;scenario.allowed=[...scenario.allowed,'pending_form'];
  for(const name of scenario.allowed){const tool=require('../../services/solopsAi/registry').registry[name],declaration=name==='pending_form'?require('../../services/solopsAi/pendingForm').declaration:tool?{name,description:tool.description,parametersJsonSchema:tool.parameters}:null;if(!declaration||!require('./solopsAiApprovedMetadata.cjs').approved(declaration))throw Error('Separate metadata approval required: '+name);}
  const run=async message=>{const input={request_id:crypto.randomUUID(),message,context:{}};let failure;for(let attempt=0;attempt<3;attempt++)try{return await provider.withSyntheticQa(req.db,actor,()=>agent.run(req,chat.id,{...input,...(attempt?{retry:true}:{})},()=>{},null,{provider:(system,contents,declarations,signal)=>provider.stream(system,contents,declarations.filter(d=>scenario.allowed.includes(d.name)),signal)}));}catch(e){failure=e;if(![429,503].includes(e.status)||attempt===2)break;await new Promise(r=>setTimeout(r,attempt?8000:2500));}throw failure;};
  try{
   for(let i=0;i<scenario.messages.length;i++){if(Number(process.env.SOLOPS_AI_QA_PACE_MS)>0)await new Promise(resolve=>setTimeout(resolve,Math.min(5000,Number(process.env.SOLOPS_AI_QA_PACE_MS))));final=await run(typeof scenario.messages[i]==='function'?scenario.messages[i]():scenario.messages[i]);events.push({turn:i+1,kinds:final.results.map(r=>r.kind),tools:final.results.map(r=>r.tool).filter(Boolean),forms:final.results.filter(r=>r.kind==='fields').map(r=>({fields:r.fields,missing:r.missing.map(f=>f.name)}))});if(i<scenario.messages.length-1)assert(!final.results.some(r=>r.kind==='confirmation'),'No complete preview before actual required information');}
   const preview=final.results.find(r=>r.kind==='confirmation'&&r.tool===scenario.tool);assert(preview,'Expected actual confirmation after all required information');
   const actual=await executor.confirm(req,chat.id,preview.id,preview.payload_hash,true);assert.equal(actual.kind,'success',JSON.stringify(actual));assert(actual.record_id,'Actual source record ID required');await scenario.verify(actual);
   let persistedFields=[];
   if(scenario.persisted){const expected=scenario.persisted();const [[saved]]=await req.db.query('SELECT * FROM `'+expected.table+'` WHERE id=?',[actual.record_id]);assert(saved,'Actual persisted row for '+scenario.name);for(const [field,value]of Object.entries(expected.values)){let found=saved[field];if(found instanceof Date)found=[found.getFullYear(),String(found.getMonth()+1).padStart(2,'0'),String(found.getDate()).padStart(2,'0')].join('-');assert.equal(typeof value==='number'?Number(found):found,value,'Persisted '+scenario.name+'.'+field);}persistedFields=Object.keys(expected.values);}

   await store.append(req,chat.id,preview.id,'assistant',{text:'The confirmed CRM operation completed.',results:[actual]});
   if(scenario.readMessage){const read=await run(scenario.readMessage(actual));const card=read.results.find(r=>r.tool===scenario.reader&&r.kind==='data');assert(card,'Follow-up resolves actual persisted record');assert.equal(Number(card.data?.data?.id),Number(scenario.readFixedId||actual.record_id),'Read-back uses the actual saved record');events.push({turn:'read_back',tools:read.results.map(r=>r.tool),kinds:read.results.map(r=>r.kind)});}
   reports.push({scenario:scenario.name,passed:true,record_id:actual.record_id,persisted_fields:persistedFields,events});
  }catch(e){error=e;reports.push({scenario:scenario.name,passed:false,status:e.status||null,message:e.message,events});}
  fs.writeFileSync(path.resolve(__dirname,'../../../.tmp/solops-ai/'+(process.env.RUN_SOLOPS_AI_CONVERSATION_CASES?'major-module-conversations-retry.json':'major-module-conversations.json')),JSON.stringify({synthetic_only:true,real_http_business_services:true,explicit_test_user_confirmation:true,reports},null,2));
  // Continue independent modules even when a provider or source fixture blocks one.
  if(error)console.error('Synthetic conversational acceptance:',scenario.name,error.status||error.message);
 }
 return reports;
};
