'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const definitions=require('./fixtures/solopsAiFinalDefinitions.cjs'),guard=require('../services/solopsAi/finalAccess');
test('final seven grouped declarations preserve strict source routes and roles',()=>{
 assert.equal(Object.keys(definitions).length,7);
 for(const tool of Object.values(definitions)){assert.equal(tool.parameters.additionalProperties,false);assert.match(tool.path,/^\/api\//);if(tool.risk==='write')assert.equal(tool.confirmation,true);}
 assert.deepEqual(definitions.quotation_tax_preview.roles,['admin','manager','sales']);assert.equal(definitions.announcement_rate_limit.parameters.properties.sendgrid_public_key,undefined);assert.equal(definitions.announcement_saved_asset_remove.finalSnapshot,true);
});
test('consumer check returns only existence and never other-team personal data',()=>{
 assert.deepEqual(definitions.consumer_number_check.project({exists:true,record:{customer_name:'PRIVATE',id:99},message:'PRIVATE'}),{data:{exists:true}});
});
test('render preview never returns HTML, confidential sample recipient or image paths to provider',()=>{
 const result=definitions.announcement_render_preview.project({data:{subject:'QA',text:'QA rendered',html:'<img src="PRIVATE">',recipient:{email:'PRIVATE'},has_recipient:true}});assert.deepEqual(result,{data:{subject:'QA',text:'QA rendered',has_recipient:true}});
});
test('rate-only request preserves original verification key in trusted source body',async()=>{
 const req={db:{query:async()=>[[{per_minute:10,sendgrid_public_key:'CURRENT_PUBLIC_VERIFICATION_KEY'}]]}};
 const body=await guard.body(req,definitions.announcement_rate_limit,{per_minute:12},{per_minute:12});assert.deepEqual(body,{per_minute:12,sendgrid_public_key:'CURRENT_PUBLIC_VERIFICATION_KEY'});
 const snapshot=await guard.snapshot(req,definitions.announcement_rate_limit,{});assert.equal(snapshot.per_minute,10);assert.equal(snapshot.verification_key_fingerprint.length,64);assert(!JSON.stringify(snapshot).includes('CURRENT_PUBLIC'));
});
test('missing saved asset is rejected and cannot pretend deletion succeeded',async()=>{
 const req={db:{query:async()=>[[]]}};await assert.rejects(guard(req,definitions.announcement_saved_asset_remove,{kind:'template',id:12}),e=>e.status===404);
});
test('group membership changes invalidate exact removal facts',async()=>{
 let contacts=[{id:1,name:'QA',email:'qa@example.invalid'}];const req={db:{query:async sql=>sql.includes('FROM crm_announcement_groups')?[[{id:4,name:'QA',revision:1}]]:[contacts]}};
 const before=await guard.snapshot(req,definitions.announcement_saved_asset_remove,{kind:'group',id:4});contacts=[...contacts,{id:2,name:'QA2',email:'qa2@example.invalid'}];const after=await guard.snapshot(req,definitions.announcement_saved_asset_remove,{kind:'group',id:4});assert.notEqual(before.membership_fingerprint,after.membership_fingerprint);
});
test('subsidy rejection requires real editor and meaningful human fields',async()=>{
 const req={user:{id:1},db:{query:async()=>[[{id:1,role_id:1,status:'Active',is_deleted:0,role_name:'Super Admin'}]]}};
 await assert.rejects(guard(req,definitions.subsidy_rejection_record,{rejection_reason:' '}),/actual rejection reason/);
});
test('report pack amendment can never silently select fallback pack for invalid type',async()=>{
 await assert.rejects(guard({}, {name:'report_workspace'}, {view:'pack',type:'leads'}),e=>e.status===400);
 await guard({}, {name:'report_workspace'}, {view:'pack',type:'sales'});
 const result=guard.projectReportPack({data:{pack:'sales',sections:{leads:Array.from({length:70},(_,id)=>({id})),unauthorized:[{secret:1}]}}});assert.equal(result.data.sections.leads.length,50);assert.equal(result.data.sections.unauthorized,undefined);
});
test('grouped saved asset removals use only exact source path and omit kind from body',async()=>{
 const seen=[],server=http.createServer((req,res)=>{let b='';req.on('data',c=>b+=c);req.on('end',()=>{seen.push({url:req.url,method:req.method,body:b});res.setHeader('content-type','application/json');res.end('{"success":true}');});});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const req={socket:{localPort:server.address().port},headers:{authorization:'Bearer qa',host:'127.0.0.1'}},dispatch=require('../services/solopsAi/transport').dispatch;await dispatch(req,definitions.announcement_saved_asset_remove,{kind:'template',id:2});await dispatch(req,definitions.announcement_saved_asset_remove,{kind:'group',id:3});assert.deepEqual(seen.map(r=>r.url),['/api/announcements/templates/2','/api/announcements/groups/3']);assert(seen.every(r=>r.method==='DELETE'&&r.body==='{}'));}finally{await new Promise(r=>server.close(r));}
});
