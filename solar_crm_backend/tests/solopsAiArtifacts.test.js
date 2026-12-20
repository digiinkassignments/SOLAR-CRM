'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {target,download}=require('../routes/solopsAiArtifacts');
test('artifact bridge accepts only reviewed fixed source paths and strict record IDs',()=>{
 for(const args of [['unknown','1'],['customer_csv','../1'],['lead_invoice','https://example.invalid'],['field_file','1?x=2'],['customer_csv','9007199254740993'],['survey_document','1',{documentId:'1/../../settings'}],['report_pack','0',{pack:'../auth'}]])assert.throws(()=>target(...args));
 assert.throws(()=>target('lead_invoice','12'));assert.throws(()=>target('lead_quotation','12'));
 assert.equal(target('customer_csv','12').path,'/api/customers/12/export?format=csv');
 assert.equal(target('survey_document','12',{documentId:'34'}).path,'/api/surveys/12/documents/34');
 assert.equal(target('report_pack','0',{pack:'financial'}).path,'/api/reports/pack?type=financial');
});
test('artifact bytes remain local and source authentication is forwarded without query tokens',async()=>{
 const seen=[];const server=http.createServer((req,res)=>{seen.push({path:req.url,auth:req.headers.authorization,host:req.headers.host});res.setHeader('Content-Type','text/csv');res.end('name,total\nQA,12\n');});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const result=await download({socket:{localPort:server.address().port},headers:{authorization:'Bearer synthetic-only',host:'qa.solops.cloud'}},target('customer_csv',12));assert.equal(result.bytes.toString(),'name,total\nQA,12\n');assert.deepEqual(seen,[{path:'/api/customers/12/export?format=csv',auth:'Bearer synthetic-only',host:'qa.solops.cloud'}]);}
 finally{await new Promise(r=>server.close(r));}
});
test('artifact download preserves source denial and does not expose its internal error content',async()=>{
 const server=http.createServer((_req,res)=>{res.writeHead(403);res.end('private source details');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{await assert.rejects(download({socket:{localPort:server.address().port},headers:{authorization:'Bearer synthetic',host:'qa.solops.cloud'}},target('field_file',12)),e=>e.status===403&&!e.message.includes('private source'));}
 finally{await new Promise(r=>server.close(r));}
});
test('artifact transport rejects oversized local responses',async()=>{
 const server=http.createServer((_req,res)=>res.end(Buffer.alloc(8*1024*1024+1)));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{await assert.rejects(download({socket:{localPort:server.address().port},headers:{authorization:'Bearer synthetic',host:'qa.solops.cloud'}},target('field_file',12)),e=>e.status===413);}
 finally{await new Promise(r=>server.close(r));}
});
