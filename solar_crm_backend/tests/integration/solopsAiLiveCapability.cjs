'use strict';
// Opt-in synthetic inference + actual agent/source reads or confirmation preview.
// Writes are never confirmed by this helper. Source execution is tested separately.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
module.exports=async function verify(req,cases,label){
 const provider=require('../../services/solopsAi/provider'),store=require('../../services/solopsAi/store'),agent=require('../../services/solopsAi/agent');
 const values=require('dotenv').parse(fs.readFileSync(path.resolve(__dirname,'../../.env')));for(const key of ['GEMINI_API_KEY','GEMINI_MODEL'])process.env[key]=values[key]||'';
 const [[actor]]=await req.db.query('SELECT id,full_name,email FROM users WHERE id=?',[req.user.id]);
 const results=[];
 for(const [tool,args]of Object.entries(cases)){
  const registered=require('../../services/solopsAi/registry').registry[tool];
  if(!registered||!require('./solopsAiApprovedMetadata.cjs').approved({name:tool,description:registered.description,parametersJsonSchema:registered.parameters}))throw Error('Separate user approval required for new or changed metadata: '+tool);
  const chat=await store.create(req),body={request_id:crypto.randomUUID(),context:{},message:`Synthetic QA only. Use ${tool} with exactly these explicit invented inputs: ${JSON.stringify(args)}. Read the real QA record or prepare a confirmation preview. Never confirm, infer completion, add fields or send external messages.`};
  const started=Date.now();let result,error;const invocations=[];
  for(let attempt=0;attempt<3;attempt++)try{
   result=await provider.withSyntheticQa(req.db,actor,()=>agent.run(req,chat.id,{...body,...(attempt?{retry:true}:{})},()=>{},null,{provider:async(system,contents,declarations,signal)=>{const response=await provider.stream(system,contents,declarations.filter(d=>d.name===tool),signal);for(const part of response.content?.parts||[])if(part.functionCall?.name===tool)invocations.push(part.functionCall.args||{});return response;}}));break;
  }catch(e){error=e;if(![429,503].includes(e.status)||attempt===2)break;await new Promise(r=>setTimeout(r,attempt?8000:2500));}
  const card=result?.results?.find(r=>r.tool===tool),canonical=require('../../services/solopsAi/policy').canonical;
  const exactArguments=invocations.some(input=>canonical(input)===canonical(args));
  const passed=['data','confirmation'].includes(card?.kind)&&exactArguments;
  results.push({tool,passed,result:card?.kind||null,exact_arguments:exactArguments,status:passed?null:error?.status||null,message:passed?null:error?.message||(!exactArguments?'Provider did not preserve the explicit synthetic inputs.':result?.text),latency_ms:Date.now()-started});
  await req.db.query("UPDATE solops_ai_actions SET state='cancelled' WHERE conversation_id=? AND owner_id=? AND state IN ('draft','pending')",[chat.id,req.user.id]);
  fs.writeFileSync(path.resolve(__dirname,`../../../.tmp/solops-ai/${label}-live.json`),JSON.stringify({synthetic_only:true,write_previews_not_confirmed:true,results},null,2));
 }
 return results;
};
