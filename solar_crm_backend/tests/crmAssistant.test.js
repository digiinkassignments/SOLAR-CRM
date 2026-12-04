const test=require('node:test'),assert=require('node:assert/strict');
const planner=require('../services/crmAssistantPlanner');const tools=require('../services/crmAssistantTools');
test('planner accepts only supported intents and strips extra model fields',()=>{assert.throws(()=>planner.validate({intent:'execute_sql',sql:'DROP TABLE leads'}));const p=planner.validate({intent:'assign',lead_query:'QA',employee_query:'QA Rep',sql:'bad',role_id:1});assert.equal(p.sql,undefined);assert.equal(p.role_id,undefined);assert.equal(p.lead_query,'QA')});
test('scope is company-admin, manager-own/team, or salesperson-own/created only',()=>{assert.equal(tools.leadScope({id:1,role_id:1}),'1=1');assert.match(tools.leadScope({id:2,role_id:2}),/manager_id=2/);assert.match(tools.leadScope({id:3,role_id:3}),/assigned_to=3 OR l.created_by=3/);assert.throws(()=>tools.leadScope({id:4,role_id:4}),{status:403})});
test('report ranges validate real dates, order and maximum one year',()=>{assert.deepEqual(tools.range('2026-12-01','2026-12-31'),{from:'2026-12-01',to:'2026-12-31'});for(const [a,b]of [['2026-02-31','2026-03-01'],['2026-99-99','2026-12-01'],['2026-12-02','2026-12-01'],['2020-01-01','2026-12-01']])assert.throws(()=>tools.range(a,b),{status:400})});
test('follow-up requires future exact IST time and next action',()=>{assert.throws(()=>tools.followupInput({date:'2099-01-01',time:'25:30',next_action:'Call'}));assert.throws(()=>tools.followupInput({date:'2020-01-01',time:'10:30',next_action:'Call'}));assert.throws(()=>tools.followupInput({date:'2099-01-01',time:'10:30'}));assert.equal(tools.followupInput({date:'2099-01-01',time:'10:30',next_action:'Call'}).time,'10:30')});
test('preview cannot create unsupported actions or access an absent/scoped-out lead',async()=>{const req={user:{id:2,role_id:2},db:{query:async()=>[[]]}};await assert.rejects(tools.preview(req,{type:'delete',lead_id:1}),{status:400});await assert.rejects(tools.preview(req,{type:'assign',lead_id:99}),{status:404})});
test('search uses bound LIKE parameters and bounded rows, no raw model SQL',async()=>{let sql,args;await tools.leads({query:async(s,a)=>{sql=s;args=a;return[[]]}},{id:3,role_id:3},"x%' OR 1=1 --");assert(!sql.includes("x%'"));assert.match(sql,/LIMIT 11/);assert(args[0].includes('OR 1=1'));assert.match(sql,/assigned_to=3/) });

test('all conversational requests use AI including previous shortcut prompts',async()=>{
 const original=global.fetch;let called=0;global.fetch=async()=>{called++;return {ok:true,status:200,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({intent:'search_leads'})}]}}]})}};
 try{assert.equal((await planner.plan('Show my latest leads',[],{enabled:true,key:'test',model:'test'})).intent,'search_leads');assert.equal(called,1);await assert.rejects(planner.plan('Show my latest leads',[],{enabled:false,key:'test'}),{status:503});}finally{global.fetch=original}
});
test('global registry rejects arbitrary modules and enforces role/record scopes',async()=>{
 const read=require('../services/crmAssistantRead');await assert.rejects(read.query({db:{},user:{id:1,role_id:1}},{module:'users; DROP TABLE leads'}),{status:400});
 assert.throws(()=>read.recordScope({id:3,role_id:3},'stock',new Set()),{status:403});
 assert.match(read.recordScope({id:2,role_id:2},'invoices',new Set(['lead_id','customer_id'])),/manager_id=2/);
 assert.match(read.recordScope({id:3,role_id:3},'invoices',new Set(['lead_id'])),/assigned_to=3/);
});

test('temporary provider overload uses verified backup and labels its source',async()=>{
 const old=global.fetch,urls=[];global.fetch=async url=>{urls.push(url);return urls.length===1?{status:503,ok:false,body:{cancel:async()=>{}}}:{status:200,ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"ok":true}'}]}}]})}};
 try{const r=await require('../services/crmAssistantProvider').generate({enabled:true,key:'qa',model:'gemini-3.5-flash-lite'},'QA',{},{});assert.equal(r.ok,true);assert.equal(r._fallback,true);assert.match(urls[1],/gemini-3.1-flash-lite/)}finally{global.fetch=old}
});

test("ambiguous owner sales requests produce multi-measure analysis",()=>{assert.equal(planner.validate({intent:"sales_report",employee_query:"QA 3"}).intent,"performance");assert.equal(planner.validate({intent:"sales_report",employee_query:"QA 3",basis:"receipts"}).intent,"sales_report")});

test("grouped graph requests always use verified grouped data",()=>{assert.equal(planner.validate({intent:"crm_query",module:"leads",operation:"count",chart:"bar",group_by:"status"}).operation,"breakdown")});

test('analysis starts with working planner model and has a different fallback',async()=>{
 const old=global.fetch,urls=[];global.fetch=async url=>{urls.push(url);return urls.length===1?{status:503,ok:false,body:{cancel:async()=>{}}}:{status:200,ok:true,json:async()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"ok":true}'}]}}]})}};
 try{const r=await require('../services/crmAssistantProvider').generate({enabled:true,key:'qa',model:'gemini-3.1-flash-lite',primary_model:'gemini-3.8-flash'},'QA',{},{});assert.match(urls[0],/gemini-3.1-flash-lite/);assert.match(urls[1],/gemini-3.5-flash-lite/);assert.equal(r._fallback,true)}finally{global.fetch=old}
});

test('new lead input validates contact details, task and role without inventing data',async()=>{
 const create=require('../services/crmAssistantCreate'),req={user:{id:3,role_id:3},db:{}};
 const base={customer_name:'QA New',mobile_number:'9876500123',email:'qa@example.invalid',date:'2099-01-01',time:'11:00',next_action:'Call'};
 const r=await create.input(req,{...base,employee_id:999});assert.equal(r.assigned_to,3);assert.equal(r.status,'New Lead');assert.equal(r.next_follow_up_time,'11:00');
 await assert.rejects(create.input(req,{...base,mobile_number:'696969696969'}),{status:400});
 await assert.rejects(create.input(req,{...base,email:'bad'}),{status:400});
 await assert.rejects(create.input(req,{...base,time:''}),{status:400});
 await assert.rejects(create.input({...req,user:{id:4,role_id:4}},base),{status:403});
});
