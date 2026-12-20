'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const decisions=require('../../docs/solops-ai-eight-operation-dispositions.json');
const {registry}=require('../services/solopsAi/registry'),policy=require('../services/solopsAi/policy');
const routes=Object.values(registry).flatMap(tool=>[{method:tool.method,path:tool.path},...Object.values(tool.variants||{})]);
for(const row of decisions.operations)test(`unsupported boundary remains closed: ${row.method} ${row.path}`,()=>{
 assert.equal(row.disposition,'reviewed-source-limitation');assert(row.reason.length>150);assert(row.source_evidence);assert(row.safe_alternative);assert(row.reopening_criteria.length>100);
 assert(!routes.some(route=>route.method===row.method&&route.path===row.path),'Unsafe source route must not receive implementation credit or become dispatchable');
});
test('no fabricated employee-transfer or background job tool name can resolve or touch the database',async()=>{
 const {resolve}=require('../services/solopsAi/executor');let queries=0;const req={db:{query:()=>{queries++;throw Error('Must not query');}}};
 for(const name of ['employee_lead_transfer','lead_source_delete','pipeline_option_delete','report_job_create','report_job_list','report_job_audit','report_job_get','report_job_retry','PATCH /api/leads/bulk-reassign'])await assert.rejects(resolve(req,name),/Unknown registered tool/);
 assert.equal(queries,0);
});
test('safe per-ID assignment is bounded, explicitly confirmed and cannot accept an employee-wide selector',()=>{
 const tool=registry.leads_bulk_assign;assert.equal(tool.confirmation,true);assert.equal(tool.snapshots,'lead_get');assert.equal(tool.parameters.properties.ids.maxItems,25);
 assert.throws(()=>policy.validate(tool.parameters,{ids:Array.from({length:26},(_,i)=>i+1),assigned_to:3}));
 assert.throws(()=>policy.validate(tool.parameters,{from_user_id:2,assigned_to:3}));
 assert.deepEqual(tool.roles,['admin','manager']);
});
test('master alternatives use deactivation only and reject irreversible delete variants',()=>{
 for(const name of ['lead_source_save','pipeline_option_save']){
  const tool=registry[name];assert.equal(tool.confirmation,true);assert.deepEqual(tool.roles,['admin','manager']);assert.equal(tool.variants.deactivate.method,'PUT');assert.deepEqual(tool.variants.deactivate.fixed,{is_active:false});
  assert.throws(()=>policy.validate(tool.parameters,{operation:'delete',id:3}));
 }
});
test('fixed local alternatives preserve tenant Host and session when invoking original source routes',async()=>{
 const seen=[],server=http.createServer((req,res)=>{let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{seen.push({path:req.url,method:req.method,host:req.headers.host,auth:req.headers.authorization,body:JSON.parse(body)});res.setHeader('content-type','application/json');res.end('{"success":true}');});});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{const req={socket:{localPort:server.address().port},headers:{host:'synthetic-tenant.invalid',authorization:'Bearer synthetic-local-session'}},dispatch=require('../services/solopsAi/transport').dispatch;
  await dispatch(req,registry.leads_bulk_assign,{ids:[7,8],assigned_to:3});
  await dispatch(req,registry.lead_source_save,{operation:'deactivate',id:4});
  await dispatch(req,registry.pipeline_option_save,{operation:'deactivate',id:5});
  assert.deepEqual(seen.map(row=>[row.method,row.path,row.body]),[['POST','/api/leads/bulk-actions',{ids:[7,8],assigned_to:3,action:'assign'}],['PUT','/api/lead-config/lead-sources/4',{is_active:false}],['PUT','/api/lead-config/pipeline-statuses/5',{is_active:false}]]);
  assert(seen.every(row=>row.host==='synthetic-tenant.invalid'&&row.auth==='Bearer synthetic-local-session'));
 }finally{await new Promise(resolve=>server.close(resolve));}
});
test('report alternative is a scoped bounded source query, not a background public artifact job',()=>{
 const query=registry.report_query;assert.equal(query.path,'/api/reports/explorer/query');assert.equal(query.feature,'has_reports');assert.equal(query.parameters.additionalProperties,false);assert.equal(query.parameters.properties.pageSize.maximum,25);
 const workspace=registry.report_workspace;assert.equal(workspace.variants.pack.path,'/api/reports/pack');assert.equal(workspace.feature,'has_reports');
 assert.throws(()=>policy.validate(query.parameters,{dataset:'leads',mode:'records',url:'https://synthetic.invalid/reports/exports'}));
});
// Controlled-source diagnostics below intentionally reproduce quarantined source
// limitations. Passing means the evidence/AI exclusion is stable, NOT that the
// original CRM operation is safe or has been repaired. No real DB/files/network.
function isolatedSource(relative,requires={}){
 const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),filename=path.join(__dirname,'..',relative),module={exports:{}};
 const context={module,exports:module.exports,__dirname:path.dirname(filename),console,Buffer,Date,setImmediate:()=>{},setInterval:()=>{},require:name=>Object.hasOwn(requires,name)?requires[name]:require(name)};
 vm.runInNewContext(fs.readFileSync(filename,'utf8'),context,{filename});return module.exports;
}
test('quarantined report job source reproduces same-number cross-tenant ownership flaw without files or worker execution',async()=>{
 const db={query:async()=>[[]]},jobs=isolatedSource('services/reportExportJobs.js',{'../utils/managerScope':{},'fs/promises':{}});
 const created=jobs.create(db,{id:7,client_id:100},'sales');
 assert.equal(jobs.get(created.id,{id:8,client_id:100}),null,'Different owner is rejected');
 assert.equal(jobs.get(created.id,{id:7,client_id:200}).id,created.id,'Known source defect: tenant is not checked');
 assert(!routes.some(route=>route.path==='/api/reports/exports/:id'),'Defective source remains unavailable through AI');
 await new Promise(resolve=>setImmediate(resolve));
});
test('quarantined employee transfer source ignores an expected-ID fifth argument and processes its current cohort',async()=>{
 const moved=[],connection={beginTransaction:async()=>{},commit:async()=>{},rollback:async()=>{},release:()=>{},query:async(sql,args)=>{if(sql.includes('SELECT id FROM leads'))return [[{id:7},{id:8}]];if(sql.startsWith('UPDATE leads'))moved.push(args[2]);return [[]];}};
 const db={getConnection:async()=>connection},model=isolatedSource('models/leadModel.js',{'../utils/managerScope':{},'../config/db':{db}});
 const result=await model.bulkReassignLeads(2,3,1,db,[7]);assert.equal(result.reassignedCount,2);assert.deepEqual(moved,[7,8]);
 assert(!routes.some(route=>route.path==='/api/leads/bulk-reassign'),'Changing cohort must not enter an exact confirmation tool');
});
test('quarantined master deletes hard-delete when active-only count misses historical/deleted references',async()=>{
 const controllers=isolatedSource('controllers/leadConfigController.js');
 for(const [method,table] of [['deleteLeadSource','custom_lead_sources'],['deletePipelineStatus','custom_lead_statuses']]){
  const statements=[],db={query:async(sql)=>{statements.push(sql);if(sql.startsWith('SELECT *'))return [[{id:4,name:'QA historical option'}]];if(sql.includes('COUNT(*)'))return [[{count:sql.includes('is_deleted = 0')?0:1}]];return [{affectedRows:1}];}};
  let status=200,result;const res={status(value){status=value;return this;},json(value){result=value;return this;}};
  await controllers[method]({params:{id:4},db},res);assert.equal(status,200);assert.equal(result.success,true);assert(statements.some(sql=>sql.startsWith('DELETE FROM '+table)),'Known source defect: deleted historical references do not prevent hard deletion');
 }
});
