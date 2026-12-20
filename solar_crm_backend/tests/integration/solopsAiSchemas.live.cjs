'use strict';
// Explicit approved metadata-only compatibility check; no business handler runs.
const fs=require('node:fs'),path=require('node:path'),mysql=require('../../node_modules/mysql2/promise');
const {registry}=require('../../services/solopsAi/registry'),provider=require('../../services/solopsAi/provider'),approved=require('./solopsAiApprovedMetadata.cjs').approved;
let admin,db;const database='qa_solops_schema_'+Date.now();
(async()=>{
 if(process.env.RUN_SOLOPS_AI_SCHEMA_LIVE!=='1')throw Error('Explicit schema-only test opt-in required.');
 const tools=Object.values(registry).filter(tool=>!tool.localOnly);
 for(const tool of tools)if(!approved({name:tool.name,description:tool.description,parametersJsonSchema:tool.parameters}))throw Error('Unapproved metadata: '+tool.name);
 const values=require('../../node_modules/dotenv').parse(fs.readFileSync(path.resolve(__dirname,'../../.env')));for(const key of ['GEMINI_API_KEY','GEMINI_MODEL'])process.env[key]=values[key]||'';
 admin=await mysql.createConnection({host:'127.0.0.1',port:3317,user:'root'});await admin.query('CREATE DATABASE `'+database+'`');
 db=mysql.createPool({host:'127.0.0.1',port:3317,user:'root',database,connectionLimit:2});await db.query('CREATE TABLE users(id INT PRIMARY KEY,full_name VARCHAR(100),email VARCHAR(100),status VARCHAR(20),is_deleted INT)');
 const actor={id:1,full_name:'QA Schema Test',email:'qa-schema@example.invalid'};await db.query("INSERT INTO users VALUES(?,?,?,'Active',0)",[actor.id,actor.full_name,actor.email]);
 const declarations=tools.map(tool=>({name:tool.name,description:tool.description,parametersJsonSchema:tool.parameters})),started=Date.now();
 const result=await provider.withSyntheticQa(db,actor,()=>provider.request({contents:[{role:'user',parts:[{text:'Schema compatibility only. Call company_info with no arguments. No business operation will be executed.'}]}],tools:[{functionDeclarations:declarations}],toolConfig:{functionCallingConfig:{mode:'ANY',allowedFunctionNames:['company_info']}},generationConfig:{maxOutputTokens:256}}));
 const passed=result.content.parts.some(part=>part.functionCall?.name==='company_info');if(!passed)throw Error('Configured model did not accept the complete registered schema batch.');
 const output={passed,registered:tools.length,model:result.model,latency_ms:Date.now()-started,schema_bytes:Buffer.byteLength(JSON.stringify(declarations)),usage:result.usage,synthetic_only:true,business_operations_executed:0,message:'All current business declarations accepted together; compatibility only.'};
 fs.writeFileSync(path.resolve(__dirname,'../../../.tmp/solops-ai/expanded-schema-verification.json'),JSON.stringify(output,null,2));console.log(JSON.stringify(output));
})().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{if(db)await db.end();if(admin){await admin.query('DROP DATABASE IF EXISTS `'+database+'`');await admin.end();}});
