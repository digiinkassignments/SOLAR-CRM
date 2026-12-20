'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const definitions={},S=(maxLength=255)=>({type:'string',maxLength}),ID={type:'integer',minimum:1},BOOL={type:'boolean'},E=(...values)=>({...S(),enum:values}),DATE={...S(10),pattern:'^\\d{4}-\\d{2}-\\d{2}$'},object=(properties,required=[])=>({type:'object',properties,required,additionalProperties:false}),array=(items,maxItems=50)=>({type:'array',items,maxItems});
function add(name,description,category,method,path,properties={},required=[],options={}){const params=[...path.matchAll(/:(\w+)/g)].map(m=>m[1]);definitions[name]={name,description,category,method,path,risk:'read',parameters:object({...Object.fromEntries(params.map(k=>[k,ID])),...properties},[...params,...required]),query:method==='GET'?Object.keys(properties):[],body:method==='GET'?[]:Object.keys(properties),...options};}
function write(...args){add(...args);Object.assign(definitions[args[0]],{risk:'write',confirmation:true});}
require('../services/solopsAi/acceptanceCompletionTools')({add,write,S,ID,BOOL,E,DATE,AM:['admin','manager'],ALL:['admin','manager','sales','engineer','finance','application-manager'],object,array});
const access=require('../services/solopsAi/acceptanceAccess');
test('acceptance declarations use reviewed fixed source routes and strict schemas',()=>{
 assert.equal(Object.keys(definitions).length,13);
 for(const tool of Object.values(definitions)){assert.equal(tool.parameters.additionalProperties,false);assert.match(tool.path,/^\/api\//);assert(!tool.path.includes('/auth'));assert(!tool.path.includes('/close-order'));if(tool.risk==='write')assert.equal(tool.confirmation,true);}
 assert.deepEqual(definitions.subsidy_document_review.roles,['admin','application-manager']);assert.equal(definitions.subsidy_document_review.attestation,true);assert.deepEqual(definitions.provider_connection_check.parameters.properties.provider.enum,['meta_ads','whatsapp','google_ads']);
 assert.equal(definitions.customer_tax_policy_save.snapshot,'company_controls_read');assert.equal(definitions.duplicate_lead_merge.acceptanceSnapshot,true);
});
test('audit projections discard secret and internal metadata recursively',()=>{
 const projected=definitions.audit_history_view.project({event:{id:1,actor_name:'Synthetic',ip_address:'secret',details:{password:'secret'},route:'/api/private',database_user:'root'}});
 assert.deepEqual(projected,{data:{id:1,actor_name:'Synthetic'}});
 assert.deepEqual(definitions.audit_history_view.project({total:4,covered:3,rows:[{table:'secret'}],gaps:['secret']}),{data:{total:4,covered:3}});
});
test('subsidy projections never transmit source documents or bank account fields',()=>{
 assert.deepEqual(definitions.subsidy_document_review.project({success:true,message:'Reviewed',data:{bank_account_no:'secret',file_url:'/uploads/x'}}),{success:true,message:'Reviewed'});
 const result=definitions.subsidy_reconciliation_view.project({data:{projects:[{project_id:3,bank_account_no:'secret'}],recent_failures:[{error_code:'QA',credential:'secret'}]}});assert.equal(JSON.stringify(result).includes('secret'),false);
});
test('GST exemption cannot infer the user CA attestation',async()=>{
 await assert.rejects(access({},definitions.customer_tax_policy_save,{type:'Residential',gst_applicable:false}),/Explicit user CA/);
 await access({},definitions.customer_tax_policy_save,{type:'Residential',gst_applicable:false,ca_confirmed:true,acknowledgement_name:'Synthetic QA'});
});
test('incomplete IDs do not reach lead or document SQL',async()=>{
 const req={db:{query:async()=>{throw Error('Unexpected query');}},user:{id:3}};
 await access(req,{name:'legacy_order_lookup'},{});assert.equal(await access.snapshot(req,definitions.duplicate_lead_merge,{}),null);
 assert.equal(await access.snapshot(req,definitions.lead_lifecycle_delete,{operation:'selected'}),null);
});
test('empty and repeated deletion selections are rejected before source writes',async()=>{
 for(const ids of [[],[3,3]])await assert.rejects(access({},definitions.lead_lifecycle_delete,{operation:'selected',ids}),/nonempty distinct/);
});
test('fresh subsidy role revocation is denied even if caller retains an old admin token',async()=>{
 const req={user:{id:1,role_id:1},db:{query:async()=>[[{id:1,role_id:3,status:'Active',is_deleted:0,role_name:'Sales'}]]}};
 await assert.rejects(access(req,definitions.subsidy_document_review,{docId:7}),e=>e.status===403);
});
test('nonexistent rejection fixes cannot produce simulated success',async()=>{
 let queries=0;const req={user:{id:1},db:{query:async()=>++queries===1?[[{id:1,role_id:1,status:'Active',is_deleted:0,role_name:'Admin'}]]:[[]]}};
 await assert.rejects(access(req,definitions.subsidy_fix_resolve,{id:77}),e=>e.status===404);assert.equal(queries,2);
});
test('profile snapshot contains a fingerprint rather than a private file path',async()=>{
 const req={user:{id:1},db:{query:async()=>[[{id:1,profile_image:'/secret/image.jpg'}]]}};
 const facts=await access.snapshot(req,definitions.my_profile_photo_remove,{});assert.equal(facts.has_photo,true);assert.equal(facts.photo_fingerprint.length,64);assert.equal(JSON.stringify(facts).includes('/secret'),false);
});
test('document replacement or review changes optimistic confirmation snapshot',async()=>{
 let path='first.pdf';const req={db:{query:async()=>[[{id:8,lead_id:3,verification_status:'pending',file_url:path}]]}};
 const before=await access.snapshot(req,definitions.subsidy_document_review,{docId:8});path='replacement.pdf';const after=await access.snapshot(req,definitions.subsidy_document_review,{docId:8});assert.notEqual(before.file_fingerprint,after.file_fingerprint);assert.equal(before.file_url,undefined);
});
test('grouped audit and lead lifecycle variants invoke only exact registered routes',async()=>{
 const seen=[];const server=http.createServer((req,res)=>{let raw='';req.on('data',c=>raw+=c);req.on('end',()=>{seen.push({method:req.method,url:req.url,body:raw?JSON.parse(raw):null});res.setHeader('Content-Type','application/json');res.end('{"success":true,"data":[]}');});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const req={socket:{localPort:server.address().port},headers:{authorization:'Bearer synthetic',host:'127.0.0.1'}},dispatch=require('../services/solopsAi/transport').dispatch;
  for(const args of [{view:'events',page:1},{view:'changes',operation:'UPDATE'},{view:'event',id:7},{view:'change',id:8},{view:'capture_health'}])await dispatch(req,definitions.audit_history_view,args);
  await dispatch(req,definitions.lead_lifecycle_delete,{operation:'one',id:9});await dispatch(req,definitions.lead_lifecycle_delete,{operation:'selected',ids:[9,10]});
  assert.deepEqual(seen.map(r=>r.url),['/api/audit?page=1','/api/audit/records?operation=UPDATE','/api/audit/7','/api/audit/records/8','/api/audit/coverage','/api/leads/9','/api/leads/bulk-delete']);assert.deepEqual(seen[6].body,{ids:[9,10]});assert.equal(seen[5].method,'DELETE');
  await assert.rejects(dispatch(req,definitions.audit_history_view,{view:'http://example.invalid'}));
 }finally{await new Promise(r=>server.close(r));}
});
module.exports={definitions};
