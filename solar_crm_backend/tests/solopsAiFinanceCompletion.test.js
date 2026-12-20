'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const original=require('../services/solopsAi/registry');
const definitions={};
test('incomplete loan lookup waits for form validation without querying undefined IDs',async()=>{
 const guard=require('../services/solopsAi/financeAccess');
 const req={db:{query:async()=>{throw Error('Incomplete input must not reach SQL');}}};
 for(const args of [{},{view:'lead'},{view:'project'},{view:'invalid',projectId:4},{view:'lead',leadId:-1},{view:'lead',leadId:'4'}])await guard(req,{name:'loan_workspace'},args);
});
test('complete loan lookup checks only the selected fixed association column',async()=>{
 const guard=require('../services/solopsAi/financeAccess'),seen=[];
 const req={db:{query:async(sql,params)=>{seen.push({sql,params});return [[]];}}};
 await guard(req,{name:'loan_workspace'},{view:'lead',leadId:17});
 await guard(req,{name:'loan_workspace'},{view:'project',projectId:18});
 assert.match(seen[0].sql,/WHERE lead_id=\?/);assert.deepEqual(seen[0].params,[17]);
 assert.match(seen[1].sql,/WHERE project_id=\?/);assert.deepEqual(seen[1].params,[18]);
});
const S=(maxLength=255)=>({type:'string',maxLength}),N=(minimum=0,maximum=1e8)=>({type:'number',minimum,maximum}),ID={type:'integer',minimum:1},E=(...values)=>({...S(),enum:values});
function add(name,description,category,method,path,properties,required,options={}){definitions[name]={name,description,category,method,path,parameters:{type:'object',properties,required,additionalProperties:false},query:method==='GET'?Object.keys(properties):[],body:method!=='GET'?Object.keys(properties):[],...options};}
function write(...args){add(...args);Object.assign(definitions[args[0]],{risk:'write',confirmation:true});}
require('../services/solopsAi/financeCompletionTools')({add,write,S,N,ID,E,DATE:original.DATE,AM:['admin','manager'],registry:original.registry});
test('finance capabilities preserve exact fixed source endpoints and do not expose arbitrary URLs',()=>{
 assert.equal(Object.keys(definitions).length,10);
 for(const d of Object.values(definitions)){assert.match(d.path,/^\/api\//);assert.equal(d.parameters.additionalProperties,false);assert(!Object.hasOwn(d.parameters.properties,'url'));if(d.risk==='write')assert.equal(d.confirmation,true);}
 assert.deepEqual(definitions.collection_receipt.roles,['admin','finance']);
 assert.equal(definitions.collection_receipt.idempotency,true);
 assert.equal(definitions.invoice_draft_update.snapshot,'invoice_get');
 assert.equal(definitions.invoice_draft_update.parameters.properties.amount_paid,undefined);
 assert.equal(definitions.invoice_draft_update.parameters.properties.status,undefined);
 assert.deepEqual(definitions.invoice_document_title.snapshotFixedArguments,{view:'invoice_billing'});
});
test('grouped loan reads route only to registered lead/project/stat endpoints',async()=>{
 const seen=[];const server=http.createServer((req,res)=>{seen.push(req.url);res.setHeader('Content-Type','application/json');res.end('{"success":true,"data":[]}');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const req={socket:{localPort:server.address().port},headers:{authorization:'Bearer synthetic',host:'127.0.0.1'}};const {dispatch}=require('../services/solopsAi/transport');for(const args of [{view:'summary'},{view:'lead',leadId:17},{view:'project',projectId:18}])await dispatch(req,definitions.loan_workspace,args);assert.deepEqual(seen,['/api/loans/stats','/api/loans/lead/17','/api/loans/project/18']);await assert.rejects(dispatch(req,definitions.loan_workspace,{view:'http://example.invalid'}));}
 finally{await new Promise(r=>server.close(r));}
});
test('confirmed collection writes send exact action and execution idempotency key',async()=>{
 const seen=[];const server=http.createServer((req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{seen.push({url:req.url,method:req.method,body:JSON.parse(body)});res.setHeader('Content-Type','application/json');res.end('{"success":true,"data":{"recorded":true}}');});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const req={socket:{localPort:server.address().port},headers:{authorization:'Bearer synthetic',host:'127.0.0.1'},aiExecutionId:'synthetic-execution-00001'};const {dispatch}=require('../services/solopsAi/transport');await dispatch(req,definitions.collection_followup,{id:3,action:'promise',note:'QA promise',promised_date:'2027-01-01'});await dispatch(req,definitions.collection_receipt,{id:3,record_key:'opening',amount:100,payment_date:'2026-12-18',payment_mode:'Cash'});assert.equal(seen[0].body.action,'promise');assert.equal(seen[0].url,'/api/customers/3/collections');assert.equal(seen[1].body.request_key,req.aiExecutionId);assert.equal(seen[1].body.id,undefined);}
 finally{await new Promise(r=>server.close(r));}
});
