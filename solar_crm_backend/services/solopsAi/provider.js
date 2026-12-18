'use strict';
const {fail,redact} = require('./policy');
const {AsyncLocalStorage}=require('node:async_hooks');
const disclosureScope=new AsyncLocalStorage();
function disclosureStatus(){
 const reference=process.env.SOLOPS_AI_DATA_POLICY_REVIEW_REFERENCE||'';
 const approved=process.env.SOLOPS_AI_DATA_POLICY_APPROVED==='reviewed-v1'&&/^[A-Za-z0-9][A-Za-z0-9._:/ -]{5,159}$/.test(reference);
 return {approved,policy_version:'reviewed-v1',review_reference:approved?reference:null,message:approved?'Reviewed company data policy configured.':'Production AI transmission is blocked until the external-provider data policy is reviewed and approved.'};
}
function assertDisclosure(){if(!disclosureStatus().approved&&!disclosureScope.getStore()?.synthetic)fail(disclosureStatus().message,503);}
async function withSyntheticQa(db,actor,fn){
 // This is a server-side QA helper, never an HTTP option. Environment flags cannot grant this scope.
 const options=db?.pool?.config?.connectionConfig;
 if(!options||options.host!=='127.0.0.1'||Number(options.port)!==3317||!/^qa_solops_[a-z0-9_]+$/i.test(options.database||'')||!/^qa[^@]*@example\.invalid$/i.test(actor?.email||'')||!/^QA[ _-]/.test(actor?.full_name||''))fail('Synthetic provider scope requires an isolated local QA database and synthetic actor.',403);
 if(!Number.isSafeInteger(Number(actor.id))||Number(actor.id)<1)fail('Synthetic provider scope requires a persisted QA actor.',403);
 const [[row]]=await db.query('SELECT DATABASE() AS schema_name');
 if(row?.schema_name!==options.database)fail('Synthetic QA database does not match its connection.',403);
 const [[persisted]]=await db.query('SELECT full_name,email FROM users WHERE id=? AND is_deleted=0 AND status=\'Active\'',[actor.id]);
 if(!persisted||persisted.full_name!==actor.full_name||persisted.email!==actor.email)fail('Synthetic provider scope actor does not match its QA record.',403);
 return disclosureScope.run({synthetic:true},fn);
}
const withheld=/^(?:email|customer_email|sender_email|phone|mobile|mobile_number|customer_phone|phone_number|address|site_address|residential_address|latitude|longitude|notes?|remarks?|description|attachments?|documents?|file_path|file_url|document_url|signature|signature_url|bank_details|account_details|contact_details|raw_payload|webhook_payload|html|html_body|body_html)$/i;
function minimiseFacts(value,depth=0){
 if(depth>9)return '[bounded]';
 if(Array.isArray(value))return value.slice(0,50).map(v=>minimiseFacts(v,depth+1));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!withheld.test(key)).map(([key,v])=>[key,minimiseFacts(v,depth+1)]));
 return redact(value);
}
function outboundBody(body){
 // Tool schemas and user-supplied action arguments remain intact. Stored CRM facts use the narrower disclosure view.
 return {...body,contents:(body.contents||[]).map(content=>({...content,parts:(content.parts||[]).map(part=>{
  if(part.functionResponse)return {...part,functionResponse:{...part.functionResponse,response:minimiseFacts(part.functionResponse.response)}};
  if(content.role==='user'&&typeof part.text==='string'){try{const envelope=JSON.parse(part.text);if(envelope&&typeof envelope==='object'&&!Array.isArray(envelope)&&Object.hasOwn(envelope,'recent_user_messages')){for(const key of ['authorised_page','company_knowledge','confirmed_execution_ledger','saved_workflow','pending_form'])if(Object.hasOwn(envelope,key))envelope[key]=minimiseFacts(envelope[key]);return {...part,text:JSON.stringify(redact(envelope))};}}catch{}}
  return part;
 })}))};
}
function configuration(){
 const key=process.env.GEMINI_API_KEY||'',model=process.env.GEMINI_MODEL||'';
 if(!key||!/^gemini-[a-zA-Z0-9._-]{1,90}$/.test(model))fail('SolOps AI needs GEMINI_API_KEY and a valid GEMINI_MODEL in backend configuration. Normal CRM is unaffected.',503);
 return {key,model};
}
async function request(body,signal,transport=fetch){
 if(transport===fetch)assertDisclosure();
 const {key,model}=configuration();body=outboundBody(body);let response;
 try{response=await transport(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000),body:JSON.stringify(body)});}
 catch(e){if(signal?.aborted)fail('Generation stopped. Review any completed actions before continuing.',409);fail('Configured Gemini model timed out or could not connect. No alternative model was used.',503);}
 if(!response.ok){await response.body?.cancel();fail(response.status===429?'Configured Gemini model quota/rate limit reached. Try again later.':response.status===404?'Configured Gemini model is unavailable (404). Ask the administrator to review GEMINI_MODEL.':response.status===400?'Configured Gemini model rejected function calling or the supplied schema (400). No model fallback was used.':'Configured Gemini model could not complete the request ('+response.status+').',response.status===429?429:503);}
 let data;try{data=await response.json();}catch{fail('Gemini returned an unreadable response.',502);}
 const candidate=data.candidates?.[0];
 if(!candidate?.content?.parts||candidate.finishReason==='MAX_TOKENS')fail('Gemini returned a blocked or incomplete response. No action was inferred.',502);
 return {content:candidate.content,usage:{input:Number(data.usageMetadata?.promptTokenCount)||0,output:Number(data.usageMetadata?.candidatesTokenCount)||0},model};
}
async function turn(system,contents,declarations,signal,transport){
 return request({systemInstruction:{parts:[{text:system}]},contents,tools:[{functionDeclarations:declarations}],toolConfig:{functionCallingConfig:{mode:'AUTO'}},generationConfig:{temperature:0.1,maxOutputTokens:4096}},signal,transport);
}
async function stream(system,contents,declarations,signal,onText=()=>{},transport=fetch){
 if(transport===fetch)assertDisclosure();
 const {key,model}=configuration(),body=outboundBody({systemInstruction:{parts:[{text:system}]},contents,tools:[{functionDeclarations:declarations}],toolConfig:{functionCallingConfig:{mode:'AUTO'}},generationConfig:{temperature:0.1,maxOutputTokens:4096}});
 let response;try{response=await transport(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(25000)]):AbortSignal.timeout(25000),body:JSON.stringify(body)});}catch{fail(signal?.aborted?'Generation stopped.':'Configured Gemini streaming could not connect. No alternative model was used.',signal?.aborted?409:503);}
 if(!response.ok){await response.body?.cancel();fail('Configured Gemini streaming failed ('+response.status+'). No fallback was used.',response.status===429?429:503);}
 const reader=response.body.getReader(),decoder=new TextDecoder(),parts=[];let buffer='',usage={},finish='',bytes=0;
 try{while(true){const c=await reader.read();if(c.done)break;bytes+=c.value.length;if(bytes>524288)fail('Gemini streaming response exceeded its bound.',502);buffer+=decoder.decode(c.value,{stream:true});const frames=buffer.split(/\r?\n\r?\n/);buffer=frames.pop();for(const frame of frames){const data=frame.split(/\r?\n/).filter(l=>l.startsWith('data:')).map(l=>l.slice(5).trim()).join('\n');if(!data||data==='[DONE]')continue;let value;try{value=JSON.parse(data);}catch{fail('Gemini returned an unreadable stream.',502);}usage=value.usageMetadata||usage;const candidate=value.candidates?.[0];finish=candidate?.finishReason||finish;for(const part of candidate?.content?.parts||[]){parts.push(part);if(part.text&&!part.thought)onText(part.text);}}}}catch(e){await reader.cancel().catch(()=>{});if(e.status)throw e;fail(signal?.aborted?'Generation stopped.':'Gemini stream was interrupted. No action was inferred.',signal?.aborted?409:503);}
 if(!parts.length||finish==='MAX_TOKENS'||['SAFETY','RECITATION','PROHIBITED_CONTENT'].includes(finish))fail('Gemini returned a blocked or incomplete stream. No action was inferred.',502);
 return {content:{role:'model',parts},usage:{input:Number(usage.promptTokenCount)||0,output:Number(usage.candidatesTokenCount)||0},model};
}
async function verify(signal,transport){
 // Two controlled requests validate both required capabilities of the configured model, without CRM facts or mutations.
 const tool=await request({contents:[{role:'user',parts:[{text:'Call compatibility_check with value ready.'}]}],tools:[{functionDeclarations:[{name:'compatibility_check',description:'Compatibility test, no business action.',parameters:{type:'object',properties:{value:{type:'string'}},required:['value']}}]}],toolConfig:{functionCallingConfig:{mode:'ANY'}},generationConfig:{maxOutputTokens:512}},signal,transport);
 if(!tool.content.parts.some(p=>p.functionCall?.name==='compatibility_check'))fail('Configured model did not return a valid function call.',502);
 const structured=await request({contents:[{role:'user',parts:[{text:'Return {"ready":true}.'}]}],generationConfig:{responseMimeType:'application/json',responseJsonSchema:{type:'object',properties:{ready:{type:'boolean'}},required:['ready'],additionalProperties:false},maxOutputTokens:512}},signal,transport);
 let parsed;try{parsed=JSON.parse(structured.content.parts.map(p=>p.text||'').join(''));}catch{fail('Configured model did not return valid structured output.',502);}
 if(parsed.ready!==true)fail('Configured model failed structured output verification.',502);
 return {model:tool.model,function_calling:true,structured_output:true,usage:{input:tool.usage.input+structured.usage.input,output:tool.usage.output+structured.usage.output}};
}
module.exports={configuration,request,turn,stream,verify,assertDisclosure,disclosureStatus,withSyntheticQa,minimiseFacts,outboundBody};
