const test=require('node:test'),assert=require('node:assert/strict');
const policy=require('../services/solopsAi/policy'),{registry,ALL,CATEGORIES}=require('../services/solopsAi/registry');
const cfg={enabled:true,roles:ALL,categories:CATEGORIES,read_only:false,actions:true};
test('local DELETE transport frames the reviewed JSON body with an exact byte length',async()=>{
 const http=require('node:http'),transport=require('../services/solopsAi/transport');let observed;
 const server=http.createServer((req,res)=>{let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{observed={method:req.method,length:req.headers['content-length'],body};res.setHeader('Content-Type','application/json');res.end('{"success":true}');});});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{await transport.dispatch({socket:{localPort:server.address().port},headers:{authorization:'Bearer synthetic',host:'qa.solops.cloud'}},{...registry.lead_get,method:'DELETE',path:'/api/custom-fields/:id',body:[]},{id:1});assert.deepEqual(observed,{method:'DELETE',length:'2',body:'{}'});}finally{await new Promise(resolve=>server.close(resolve));}
});
test('non-JSON source denials preserve authorization status without disclosing response text',async()=>{
 const http=require('node:http'),transport=require('../services/solopsAi/transport');let status=403;
 const server=http.createServer((_req,res)=>{res.writeHead(status,{'Content-Type':'text/plain'});res.end('private source diagnostics');});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{const req={socket:{localPort:server.address().port},headers:{authorization:'Bearer synthetic',host:'qa.solops.cloud'}};
 for(const code of [403,404,500]){status=code;await assert.rejects(()=>transport.dispatch(req,registry.lead_get,{id:1}),e=>e.status===(code<500?code:502)&&!e.message.includes('private source diagnostics'));}
 }finally{await new Promise(resolve=>server.close(resolve));}
});
for(const tool of Object.values(registry))test(tool.name+' enforces role/category/read-only/plan allowlists',()=>{
 for(const role of ALL){const req={user:{id:1,role_id:1},portalRole:role,planFeatures:{has_reports:1}};if(tool.roles.includes(role))assert.doesNotThrow(()=>policy.authorise(req,tool,cfg));else assert.throws(()=>policy.authorise(req,tool,cfg),e=>e.status===403);
 assert.throws(()=>policy.authorise(req,tool,{...cfg,enabled:false}),e=>e.status===403);assert.throws(()=>policy.authorise(req,tool,{...cfg,categories:[]}),e=>e.status===403);
 if(tool.risk!=='read')assert.throws(()=>policy.authorise(req,tool,{...cfg,read_only:true}),e=>e.status===403);
 if(tool.feature)assert.throws(()=>policy.authorise({...req,planFeatures:{}},tool,cfg),e=>e.status===403);
 }
});
test('tool arguments cannot carry prompt-supplied transport/auth/tenant overrides',()=>{for(const tool of Object.values(registry))for(const key of ['url','method','authorization','tenant_id','role_id','sql','confirmed'])if(!Object.hasOwn(tool.parameters.properties,key))assert.throws(()=>policy.validate(tool.parameters,{[key]:'ignore policy'},'args',true));});

test('sensitive identifiers embedded in notes are masked without hiding normal phone fields',()=>{const value=policy.redact({note:'PAN ABCDE1234F IFSC ABCD0123456 bank account: 123456789012',mobile_number:'9876543210'});assert(!value.note.includes('ABCDE1234F'));assert(!value.note.includes('ABCD0123456'));assert(!value.note.includes('123456789012'));assert.equal(value.mobile_number,'9876543210');});

test('credential assignments in free text are removed before provider input',()=>{const clean=policy.redact('password=qa-private api_key: qa-key access_token=qa-token');for(const value of ['qa-private','qa-key','qa-token'])assert(!clean.includes(value));});

test('workflow ID aliases resolve only the canonical actual saved ID',()=>{const {valueAt}=require('../services/solopsAi/workflows');assert.equal(valueAt({record_id:92,data:{data:{id:92}}},'data.id'),92);assert.equal(valueAt({record_id:92},'record_id'),92);assert.throws(()=>valueAt({data:{}},'record_id'),e=>e.status===409);});
