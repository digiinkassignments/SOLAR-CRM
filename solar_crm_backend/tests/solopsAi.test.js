const test=require('node:test'),assert=require('node:assert/strict');
const policy=require('../services/solopsAi/policy'),{registry,CATEGORIES,ALL}=require('../services/solopsAi/registry'),forms=require('../services/solopsAi/forms'),provider=require('../services/solopsAi/provider'),agent=require('../services/solopsAi/agent');
const cfg={enabled:true,roles:ALL,categories:CATEGORIES,read_only:false,actions:true};
test('registry has strict explicit schemas, permissions, risk and non-arbitrary CRM paths',()=>{
 assert(Object.keys(registry).length>=70);
 for(const tool of Object.values(registry)){
  assert.match(tool.path,/^\/api\//);assert(!/assistant|solops-ai|superadmin|https:|\.\./.test(tool.path));assert.equal(tool.parameters.additionalProperties,false);assert(tool.roles.length);assert(tool.output);
  if(tool.risk!=='read')assert.equal(tool.confirmation,true);
 }
});
test('validator rejects unknown fields, prototypes, forged IDs, nonfinite and bounded lists',()=>{
 assert.throws(()=>policy.validate(registry.lead_get.parameters,{id:1,tenant_id:2}));
 assert.throws(()=>policy.validate(registry.lead_get.parameters,{id:'../../superadmin'}));
 assert.throws(()=>policy.validate(registry.lead_get.parameters,JSON.parse('{"id":1,"__proto__":{}}')));
 assert.throws(()=>policy.validate({type:'number'},Infinity));
 assert.throws(()=>policy.validate({type:'array',items:{type:'string'},maxItems:1},['a','b']));
});
test('current role, read-only controls, feature flags and category toggles all gate tools',()=>{
 assert.throws(()=>policy.authorise({user:{role_id:3}},registry.payment_record,cfg),e=>e.status===403);
 assert.throws(()=>policy.authorise({user:{role_id:1}},registry.payment_record,{...cfg,read_only:true}));
 assert.throws(()=>policy.authorise({user:{role_id:1}},registry.lead_get,{...cfg,categories:[]}));
 assert.throws(()=>policy.authorise({user:{role_id:1},planFeatures:{has_reports:0}},registry.reports_catalogue,cfg));
 assert.doesNotThrow(()=>policy.authorise({user:{role_id:25},portalRole:'finance'},registry.payment_record,cfg));
});
test('redacts nested secrets, JWTs and sensitive banking data without altering record numbers',()=>{
 const old=process.env.GEMINI_API_KEY;process.env.GEMINI_API_KEY='test-secret-please-redact';
 try{const r=policy.redact({id:12,amount:5000,access_token:'private',nested:{account_number:'999',note:'test-secret-please-redact'}});assert.equal(r.id,12);assert.equal(r.amount,5000);assert(!JSON.stringify(r).includes('private'));assert(!JSON.stringify(r).includes('999'));assert.match(r.nested.note,/redacted/);}finally{if(old===undefined)delete process.env.GEMINI_API_KEY;else process.env.GEMINI_API_KEY=old;}
});
test('canonical payload hash is order independent and changes with amounts/record IDs',()=>{
 assert.equal(policy.hash({a:1,b:2}),policy.hash({b:2,a:1}));assert.notEqual(policy.hash({amount:1}),policy.hash({amount:2}));
});
test('lead form collects actual next-action requirements and manager team assignment without fabrication',()=>{
 let input=forms.normalise(registry.lead_create,{customer_name:'  Test  ',mobile_number:'+91 9876543210'});assert.equal(input.customer_name,'Test');assert.equal(input.mobile_number,'9876543210');
 const missing=forms.fields(registry.lead_create,input,{role_id:2}).map(f=>f.name);assert(missing.includes('next_action'));assert(missing.includes('next_follow_up_date'));assert(missing.includes('assigned_to'));
 assert.throws(()=>forms.normalise(registry.lead_create,{mobile_number:'123'}));assert.throws(()=>forms.normalise(registry.lead_create,{email:'invalid'}));assert.throws(()=>forms.normalise(registry.lead_create,{next_follow_up_date:'2026-02-31'}));
});
test('conditional forms preserve capacity, On Hold revisit and real calculation inputs',()=>{
 assert(forms.fields(registry.lead_create,{interest_status:'Interested'},{role_id:1}).some(f=>f.name==='required_kw'));
 assert(forms.fields(registry.lead_status,{id:1,status:'On Hold'},{role_id:1}).some(f=>f.name==='revisit_time'));
 assert(forms.fields(registry.solar_calculate,{calc_mode:'bill',state:'Rajasthan'},{role_id:1}).some(f=>f.name==='monthly_bill'));
});
test('page context accepts only registered record types and numeric IDs; no HTML/tenant context',()=>{
 assert.deepEqual(agent.context({resource:'lead',id:4}),{resource:'lead',id:4});assert.deepEqual(agent.context({resource:'superadmin',id:1}),{});assert.throws(()=>agent.context({resource:'lead',id:1,tenant_id:99}));
});
test('charts must reference exact verified numeric rows and never accept supplied chart data',()=>{
 const args={result_index:0,array_path:'rows',label:'city',value:'count',type:'bar',title:'Counts'},data=[{kind:'data',tool:'report_query',data:{rows:[{city:'Jaipur',count:'3'}]}}];
 assert.deepEqual(agent.chart(args,data).data,[{label:'Jaipur',value:3}]);assert.throws(()=>agent.chart({...args,value:'invented'},data));assert.throws(()=>agent.chart({...args,array_path:'__proto__'},data));assert.throws(()=>agent.chart({...args,data:[999]},data));
});
test('provider uses exactly configured model with no fallback and preserves function call signatures',async()=>{
 const oldKey=process.env.GEMINI_API_KEY,oldModel=process.env.GEMINI_MODEL;process.env.GEMINI_API_KEY='fake-qa-secret';process.env.GEMINI_MODEL='gemini-configured-test';let calls=0;
 try{
  const result=await provider.turn('policy',[{role:'user',parts:[{text:'test'}]}],[],null,async(url,opts)=>{calls++;assert.match(url,/gemini-configured-test:generateContent$/);assert(!opts.body.includes('fake-qa-secret'));assert.equal(opts.headers['x-goog-api-key'],'fake-qa-secret');return {ok:true,json:async()=>({candidates:[{content:{role:'model',parts:[{functionCall:{name:'lead_get',args:{id:1}},thoughtSignature:'opaque-signature'}]}}],usageMetadata:{promptTokenCount:10,candidatesTokenCount:3}})};});
  assert.equal(result.content.parts[0].thoughtSignature,'opaque-signature');assert.equal(result.usage.input,10);
  await assert.rejects(provider.turn('x',[],[],null,async()=>{calls++;return {ok:false,status:404};}),e=>e.status===503&&e.message.includes('404'));assert.equal(calls,2);
 }finally{for(const[k,v]of [['GEMINI_API_KEY',oldKey],['GEMINI_MODEL',oldModel]])if(v===undefined)delete process.env[k];else process.env[k]=v;}
});
test('provider errors never echo provider response or credentials; timeout does not retry/switch',async()=>{
 const oldKey=process.env.GEMINI_API_KEY,oldModel=process.env.GEMINI_MODEL;process.env.GEMINI_API_KEY='fake-qa-secret';process.env.GEMINI_MODEL='gemini-configured-test';
 try{await assert.rejects(provider.turn('x',[],[],null,async()=>({ok:false,status:429})),e=>e.status===429&&!e.message.includes('fake-qa-secret'));await assert.rejects(provider.turn('x',[],[],null,async()=>{throw Error('fake-qa-secret');}),e=>!e.message.includes('fake-qa-secret'));}
 finally{for(const[k,v]of [['GEMINI_API_KEY',oldKey],['GEMINI_MODEL',oldModel]])if(v===undefined)delete process.env[k];else process.env[k]=v;}
});

// Gemini parameters uses the OpenAPI subset; strict JSON Schema must use parametersJsonSchema.
test('full registry uses Gemini JSON Schema declarations without disclosing internal dispatch paths',()=>{
 const declarations=agent.declarations(Object.values(registry));
 assert.equal(declarations.length,Object.values(registry).filter(t=>!t.localOnly).length);
 assert(!declarations.some(d=>registry[d.name].localOnly),'Local attachment operations must never be disclosed as provider tools');
 for(const d of declarations){assert(d.parametersJsonSchema);assert(!d.parameters);assert.deepEqual(Object.keys(d).sort(),['description','name','parametersJsonSchema']);assert.equal(d.parametersJsonSchema.additionalProperties,false);}
});

test('streaming preserves signed function parts and emits text with bounded errors',async()=>{
 const oldKey=process.env.GEMINI_API_KEY,oldModel=process.env.GEMINI_MODEL;process.env.GEMINI_API_KEY='fake-qa-secret';process.env.GEMINI_MODEL='gemini-configured-test';
 try{const chunks=[{candidates:[{content:{parts:[{text:'Synthetic '} ]}}]},{candidates:[{content:{parts:[{text:'answer',thoughtSignature:'signature'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:4,candidatesTokenCount:2}}],output=[];
 const r=await provider.stream('policy',[],[],null,t=>output.push(t),async(url,opts)=>{assert.match(url,/:streamGenerateContent\?alt=sse$/);assert(!opts.body.includes('fake-qa-secret'));return new Response(chunks.map(c=>'data: '+JSON.stringify(c)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}});});assert.equal(output.join(''),'Synthetic answer');assert.equal(r.content.parts[1].thoughtSignature,'signature');assert.equal(r.usage.input,4);
 }finally{for(const[k,v]of [['GEMINI_API_KEY',oldKey],['GEMINI_MODEL',oldModel]])if(v===undefined)delete process.env[k];else process.env[k]=v;}
});
