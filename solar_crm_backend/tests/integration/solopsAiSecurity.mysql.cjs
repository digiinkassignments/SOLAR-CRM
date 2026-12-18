// Disposable local-only concurrency checks. No provider, .env, or production data.
'use strict';
const assert=require('node:assert/strict'),mysql=require('../../node_modules/mysql2/promise');
const store=require('../../services/solopsAi/store'),wf=require('../../services/solopsAi/workflows'),policy=require('../../services/solopsAi/policy'),{ALL,CATEGORIES}=require('../../services/solopsAi/registry');
let admin,db,checks=0;const database='qa_solops_ai_security_'+Date.now();
const ok=(v)=>{assert(v);checks++;};
(async()=>{admin=await mysql.createConnection({host:'127.0.0.1',port:3317,user:'root'});await admin.query('CREATE DATABASE `'+database+'`');db=mysql.createPool({host:'127.0.0.1',port:3317,user:'root',database,connectionLimit:5});await store.ensure(db);
 const req={db,user:{id:1,role_id:1},clientInfo:{id:99},body:{version:0,enabled:true,read_only:false,actions:true,roles:ALL,categories:CATEGORIES}};await store.saveConfig(req);const chat=await store.create(req);
 const plan={title:'Synthetic assignment',steps:[{tool:'lead_assign',args_json:JSON.stringify({id:88,assigned_to:3})}]};
 const starts=await Promise.allSettled([wf.create(req,chat.id,plan),wf.create(req,chat.id,plan)]);ok(starts.filter(r=>r.status==='fulfilled').length===1);const [[n]]=await db.query("SELECT COUNT(*) n FROM solops_ai_workflows WHERE state='active'");ok(Number(n.n)===1);
 let enter,release;const entered=new Promise(r=>enter=r),gate=new Promise(r=>release=r);const dispatch=async()=>{enter();await gate;return {data:{id:88,assigned_to:2}};};const first=wf.next(req,chat.id,dispatch);await entered;
 await assert.rejects(()=>wf.next(req,chat.id,dispatch),e=>e.status===409);checks++;
 await assert.rejects(()=>wf.cancel(req,chat.id),e=>e.status===409);checks++;
 release();const preview=await first;ok(preview.kind==='confirmation');const [[actions]]=await db.query("SELECT COUNT(*) n FROM solops_ai_actions WHERE state='pending'");ok(Number(actions.n)===1);
 await wf.cancel(req,chat.id);const [[cancelled]]=await db.query('SELECT state FROM solops_ai_actions WHERE id=?',[preview.id]);ok(cancelled.state==='cancelled');
 await wf.create(req,chat.id,plan);const preview2=await wf.next(req,chat.id,async()=>({data:{id:88}}));await db.query("UPDATE solops_ai_actions SET state='executing' WHERE id=?",[preview2.id]);await assert.rejects(()=>wf.cancel(req,chat.id),e=>e.status===409);checks++;ok((await wf.current(req,chat.id)).state==='active');
 await assert.rejects(()=>store.remove(req,chat.id),e=>e.status===409);checks++;
 await db.query("UPDATE solops_ai_actions SET state='uncertain' WHERE id=?",[preview2.id]);
 await store.remove(req,chat.id);const [[plansLeft]]=await db.query('SELECT COUNT(*) n FROM solops_ai_workflows WHERE conversation_id=?',[chat.id]);ok(Number(plansLeft.n)===0);

 await assert.rejects(()=>wf.current({...req,user:{id:2,role_id:1}},chat.id),e=>e.status===404);checks++;
 ok(!JSON.stringify(policy.redact({password:'hidden',nested:{access_token:'hidden',safe:'Bearer abcdef'}})).includes('hidden'));
 console.log(JSON.stringify({suite:'solops-ai-security-local-db',checks,passed:true}));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(db)await db.end();if(admin){await admin.query('DROP DATABASE IF EXISTS `'+database+'`');await admin.end();}});
