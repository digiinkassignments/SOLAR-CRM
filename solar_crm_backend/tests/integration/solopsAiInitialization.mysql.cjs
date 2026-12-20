'use strict';
const assert=require('node:assert/strict'),mysql=require('mysql2/promise'),schema=require('../../services/solopsAi/schema'),{initialize}=require('../../scripts/initializeSolopsAi.cjs');
(async()=>{const root=await mysql.createConnection({host:'127.0.0.1',port:3317,user:'root'}),name='qa_solops_init_'+Date.now();let db,checks=0;
try{await root.query('CREATE DATABASE `'+name+'`');db=mysql.createPool({host:'127.0.0.1',port:3317,user:'root',database:name,connectionLimit:4});
process.env.SOLOPS_AI_SCHEMA_MODE='preinitialized';await assert.rejects(()=>schema.ensure(db,schema.definitions),e=>e.code==='AI_SCHEMA_REQUIRED');checks++;
const [before]=await db.query('SHOW TABLES');assert.equal(before.length,0);checks++;
await Promise.all([initialize(db),initialize(db)]);checks++;assert.equal((await initialize(db)).tables,9);checks++;
await schema.ensure(db,[...schema.definitions,schema.workflowDefinition]);checks++;
await db.query("INSERT INTO solops_ai_conversations(id,owner_id,title,context_json,summary) VALUES('00000000-0000-4000-8000-000000000001',1,'Existing QA','{}','preserve')");await initialize(db);const [[r]]=await db.query('SELECT summary FROM solops_ai_conversations');assert.equal(r.summary,'preserve');checks++;
const [indexes]=await db.query('SHOW INDEX FROM solops_ai_actions');assert(indexes.some(i=>i.Key_name==='actor_action'));checks++;
const c=await db.getConnection();try{const [[a]]=await c.query("SELECT GET_LOCK('qa_solops_init_lock',0) n");assert.equal(a.n,1);await c.query("SELECT RELEASE_LOCK('qa_solops_init_lock')");checks++;}finally{c.release();}
console.log('PASS '+checks+' isolated initialization checks: concurrent/idempotent/history/index/advisory-lock/preinitialized fail-closed.');
}finally{delete process.env.SOLOPS_AI_SCHEMA_MODE;if(db)await db.end();await root.query('DROP DATABASE `'+name+'`');await root.end();}})().catch(e=>{console.error(e);process.exitCode=1;});
