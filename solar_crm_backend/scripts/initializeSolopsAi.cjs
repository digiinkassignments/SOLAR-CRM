'use strict';
// Explicit staging/local initialization only; never loads the application .env.
const mysql=require('mysql2/promise'),schema=require('../services/solopsAi/schema');
async function initialize(db){await schema.ensure(db,[...schema.definitions,schema.workflowDefinition,require('../services/solopsAi/attachmentSchema').definition],{initialize:true});const [tables]=await db.query("SHOW TABLES LIKE 'solops_ai_%'");return {tables:tables.length,initialized:true};}
if(require.main===module)(async()=>{
 if(process.env.SOLOPS_AI_INITIALIZATION_TARGET!=='staging')throw Error('Set an explicitly reviewed staging target; production initialization is not supported by this command.');
 const args=process.argv.slice(2),database=args[args.indexOf('--database')+1];
 if(!args.includes('--database')||!/^[a-zA-Z0-9_]{1,64}$/.test(database||''))throw Error('Supply one explicit --database staging name.');
 const db=mysql.createPool({host:process.env.SOLOPS_AI_INIT_HOST||'127.0.0.1',port:Number(process.env.SOLOPS_AI_INIT_PORT||3306),user:process.env.SOLOPS_AI_INIT_USER,password:process.env.SOLOPS_AI_INIT_PASSWORD,database,connectionLimit:3});
 try{const result=await initialize(db);console.log(JSON.stringify(result));}finally{await db.end();}
})().catch(()=>{console.error('Initialization failed; inspect target privileges and schema using a database administrator. No business tables are dropped or converted.');process.exitCode=1;});
module.exports={initialize};
