'use strict';
// Explicit metadata/synthetic-only QA. Never loads production database settings.
const fs=require('node:fs'),path=require('node:path'),mysql=require('mysql2/promise');
const {registry}=require('../services/solopsAi/registry'),provider=require('../services/solopsAi/provider');
(async()=>{
 const database='qa_solops_schemas_'+Date.now(),root=await mysql.createConnection({host:'127.0.0.1',port:3317,user:'root'});let db;
 try{
  await root.query('CREATE DATABASE `'+database+'`');db=mysql.createPool({host:'127.0.0.1',port:3317,user:'root',database,connectionLimit:2});
  await db.query('CREATE TABLE users(id INT PRIMARY KEY,full_name VARCHAR(100),email VARCHAR(150),status VARCHAR(20),is_deleted TINYINT)');
  const actor={id:1,full_name:'QA Schema',email:'qaschema@example.invalid'};await db.query("INSERT INTO users VALUES(?,?,?,'Active',0)",[actor.id,actor.full_name,actor.email]);
  const values=require('dotenv').parse(fs.readFileSync(path.join(__dirname,'../.env')));for(const k of ['GEMINI_API_KEY','GEMINI_MODEL'])process.env[k]=values[k]||'';
  const declarations=Object.values(registry).filter(t=>!t.localOnly).map(t=>({name:t.name,description:t.description,parametersJsonSchema:t.parameters})).filter(require('../tests/integration/solopsAiApprovedMetadata.cjs').approved);
  const workflow=structuredClone(require('../services/solopsAi/workflows').declaration);workflow.parametersJsonSchema.properties.steps.items.properties.tool.enum=declarations.map(t=>t.name);
  const pendingForm=require('../services/solopsAi/pendingForm').declaration;
  if(!require('../tests/integration/solopsAiApprovedMetadata.cjs').approved(pendingForm))throw Error('Pending form metadata approval required.');
  const started=Date.now();let result,last;
  for(let attempt=0;attempt<3;attempt++){
   try{result=await provider.withSyntheticQa(db,actor,()=>provider.request({contents:[{role:'user',parts:[{text:'Synthetic schema compatibility check only. Call company_info with empty arguments.'}]}],tools:[{functionDeclarations:[...declarations,workflow,pendingForm]}],toolConfig:{functionCallingConfig:{mode:'ANY',allowedFunctionNames:['company_info']}},generationConfig:{maxOutputTokens:512}}));break;}
   catch(e){last=e;if(![429,503].includes(e.status)||attempt===2)break;await new Promise(r=>setTimeout(r,attempt?8000:2500));}
  }
  const passed=!!result?.content?.parts?.some(p=>p.functionCall?.name==='company_info');
  const report={passed,registered:declarations.length,workflow:true,pending_form:true,model:process.env.GEMINI_MODEL,latency_ms:Date.now()-started,schema_bytes:Buffer.byteLength(JSON.stringify(declarations)),usage:result?.usage,status:last?.status||null,message:passed?'Schema compatibility only; no business operation executed.':last?.message};
  fs.writeFileSync(path.join(__dirname,'../../.tmp/solops-ai/expanded-schema-verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(!passed)process.exitCode=1;
 }finally{if(db)await db.end();await root.query('DROP DATABASE `'+database+'`');await root.end();}
})().catch(e=>{console.error(e.status||'QA_ERROR',e.message);process.exitCode=1;});
