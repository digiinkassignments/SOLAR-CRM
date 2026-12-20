'use strict';
// Isolated API-fixture callback. No provider metadata or external delivery.
module.exports=async({db,req,chat,executor,execute,ok:baseOk,seed})=>{
 let lifecycleChecks=0;const ok=(condition,label)=>{baseOk(condition,label);lifecycleChecks++;};
 const assert=require('node:assert/strict'),crypto=require('node:crypto'),jwt=require('jsonwebtoken'),store=require('../../services/solopsAi/store');
 const read=async(tool,args={},r=req,c=chat)=>{const x=await executor.prepare(r,c,tool,args);assert.equal(x.kind,'data',JSON.stringify(x));return x;};
 const denied=async(r,c,tool,args,label)=>{try{const x=await executor.prepare(r,c,tool,args);assert(['validation_error','error'].includes(x.kind),JSON.stringify(x));}catch(e){assert([400,403,404,409,422].includes(e.status),e.message);}ok(true,label);};
 const actor=(id,role)=>({...req,user:{id,role_id:role},portalRole:role===2?'manager':'sales',headers:{...req.headers,authorization:'Bearer '+jwt.sign({id,role_id:role,client_id:42},process.env.JWT_SECRET)}});
 const manager=actor(2,2),managerChat=(await store.create(manager)).id,sales=actor(3,3),salesChat=(await store.create(sales)).id;
 await read('report_workspace',{view:'saved'});await read('report_workspace',{view:'drilldown',type:'leads',limit:5});await read('report_workspace',{view:'predictive'});ok(true,'All actual report workspace variants execute');
 const config={dataset:'leads',mode:'records'};assert.equal((await execute('saved_report_change',{operation:'save',name:'QA Lifecycle report',config})).kind,'success');
 const [[saved]]=await db.query("SELECT id FROM crm_saved_reports WHERE user_id=1 AND name='QA Lifecycle report' ORDER BY id DESC LIMIT 1");assert(saved);ok(true,'Saved report actual definition persisted');
 await denied(manager,managerChat,'saved_report_change',{operation:'remove',id:saved.id},'Another actor saved report cannot be removed');await denied(req,chat,'saved_report_change',{operation:'remove',id:2147483000},'Missing saved report is not simulated success');
 await denied(req,chat,'saved_report_change',{operation:'save',name:'QA Invalid field',config:{dataset:'leads',mode:'records',columns:['not_a_catalogue_field']}},'Invalid report fields rejected before persistence');
 assert.equal((await execute('saved_report_change',{operation:'remove',id:saved.id})).kind,'success');const [[removed]]=await db.query('SELECT COUNT(*) n FROM crm_saved_reports WHERE id=?',[saved.id]);assert.equal(Number(removed.n),0);ok(true,'Own saved report actually removed');
 await denied({...req,planFeatures:{...req.planFeatures,has_reports:0}},chat,'report_workspace',{view:'saved'},'Report entitlement enforced locally');
 await denied(sales,salesChat,'report_workspace',{view:'saved'},'Sales cannot access report workspace');
 const customer=await execute('customer_create',{customer_name:'QA Lifecycle customer',mobile_number:'9876500751',solar_requirement:'Residential'});assert.equal(customer.kind,'success');const customerId=customer.record_id;
 await read('customer_recycle_view',{view:'impact',id:customerId});await read('customer_recycle_view',{view:'recycle'});ok(true,'Customer impact and recycle actual source reads');
 const remind=await execute('collection_bulk_action',{action:'reminder',ids:[customerId]});assert.equal(remind.kind,'success',JSON.stringify(remind));assert(JSON.stringify(remind).includes('wa.me'));ok(true,'Bulk reminder prepares source links without sending');
 assert.equal((await execute('collection_bulk_action',{action:'assign',ids:[customerId],owner_id:1})).kind,'success');const [[state]]=await db.query('SELECT owner_id FROM customer_collection_state WHERE customer_id=?',[customerId]);assert.equal(Number(state.owner_id),1);ok(true,'Bulk collection owner actually assigned');
 await denied(req,chat,'collection_bulk_action',{action:'reminder',ids:[customerId,2147483000]},'Bulk action validates every selected customer');
 assert.equal((await execute('customer_archive',{id:customerId})).kind,'success');const [[archived]]=await db.query('SELECT status FROM customers WHERE id=?',[customerId]);assert.equal(archived.status,'Archived');const [[bin]]=await db.query('SELECT customer_id FROM customer_recycle WHERE customer_id=?',[customerId]);assert.equal(Number(bin.customer_id),customerId);ok(true,'Customer actually archived by status and added to recycle bin');
 await denied(req,chat,'customer_archive',{id:customerId},'Already archived customer not re-archived');
 const project=await execute('project_create',{customer_name:'QA Lifecycle project',customer_phone:'9876500752',system_capacity_kw:5});assert.equal(project.kind,'success');const projectId=project.record_id;
 const po=await execute('purchase_order_save',{operation:'create',project_id:projectId,vendor_name:'QA Lifecycle vendor',items:[{name:'QA panel',quantity:1,unit_price:100,unit:'Nos'}]});assert.equal(po.kind,'success');const purchaseId=po.record_id;
 assert.equal((await execute('purchase_order_archive',{id:purchaseId})).kind,'success');const [[poRow]]=await db.query('SELECT is_deleted FROM purchase_orders WHERE id=?',[purchaseId]);assert.equal(Number(poRow.is_deleted),1);ok(true,'Purchase order actual soft archive');
 await denied(req,chat,'purchase_order_archive',{id:purchaseId},'Archived purchase order not removed again');
 assert.equal((await execute('project_archive',{id:projectId})).kind,'success');const [[projectRow]]=await db.query('SELECT is_deleted FROM projects WHERE id=?',[projectId]);assert.equal(Number(projectRow.is_deleted),1);ok(true,'Project actual soft archive');
 await denied(req,chat,'project_archive',{id:projectId},'Archived project not removed again');
 const invoice=await execute('invoice_draft',{customer_name:'QA Lifecycle invoice',customer_phone:'9876500753',customer_type:'Residential',invoice_date:'2026-12-18',base_amount:100,installation_amount:0,discount_amount:0,subsidy_amount:0,gst_mode:'none',gst_rate:0});assert.equal(invoice.kind,'success');const invoiceId=invoice.record_id;
 assert.equal((await execute('invoice_draft_remove',{id:invoiceId})).kind,'success');const [[invoiceRow]]=await db.query('SELECT COUNT(*) n FROM invoices WHERE id=?',[invoiceId]);assert.equal(Number(invoiceRow.n),0);ok(true,'Unissued invoice draft actually deleted');
 await denied(req,chat,'invoice_draft_remove',{id:invoiceId},'Missing draft does not simulate removal');
 await read('manager_company_overview',{},manager,managerChat);ok(true,'Manager company overview actual scoped source executes');await denied(req,chat,'manager_company_overview',{},'Admin cannot impersonate manager-only overview');
 const meeting=await execute('meeting_create',{title:'QA Lifecycle retry',start:'2027-01-15T10:00:00+05:30',end:'2027-01-15T10:30:00+05:30',color:'#2563EB',reminder_minutes:'15'});assert.equal(meeting.kind,'success',JSON.stringify(meeting));
 const eventId=meeting.record_id||meeting.data?.data?.id;assert.equal(typeof eventId,'string',JSON.stringify(meeting));const [[event]]=await db.query('SELECT version FROM crm_calendar_events WHERE id=?',[eventId]);
 for(const [index,state]of ['failed','sent','uncertain'].entries())await db.query('INSERT INTO crm_calendar_jobs(id,event_id,event_version,recipient_key,channel,kind,email,payload,state,attempts,available_ms) VALUES(?,?,?,?,?,?,?,?,?,2,?)',[crypto.randomUUID(),eventId,event.version,'qa-lifecycle-'+index,'email','invitation',`qa${index}@example.invalid`,'{}',state,Date.now()+86400000]);
 assert.equal((await execute('meeting_delivery_retry',{id:eventId})).kind,'success');const [jobs]=await db.query("SELECT recipient_key,state,attempts FROM crm_calendar_jobs WHERE event_id=? AND recipient_key LIKE 'qa-lifecycle-%' ORDER BY recipient_key",[eventId]);assert.deepEqual(jobs.map(r=>r.state),['queued','sent','uncertain']);assert.equal(jobs[0].attempts,0);ok(true,'Calendar retries only definite failed jobs; accepted and uncertain preserved');
 const retryPreview=await executor.prepare(req,chat,'meeting_delivery_retry',{id:eventId});assert.equal(retryPreview.kind,'confirmation');await db.query('UPDATE crm_calendar_events SET version=version+1 WHERE id=?',[eventId]);await assert.rejects(()=>executor.confirm(req,chat,retryPreview.id,retryPreview.payload_hash,false),e=>e.status===409);ok(true,'Calendar retry rejects changed event version after preview');
 for(const [tool,args]of [['customer_archive',{id:customerId}],['project_archive',{id:projectId}],['purchase_order_archive',{id:purchaseId}],['invoice_draft_remove',{id:invoiceId}],['collection_bulk_action',{action:'reminder',ids:[customerId]}]])await denied(sales,salesChat,tool,args,'Role denial '+tool);
 if(process.env.RUN_SOLOPS_AI_REPORT_LIFECYCLE_LIVE==='1'){
  // Fresh eligible records: the positive source suite deliberately archived its
  // originals. Gemini may only read or prepare; no live write is confirmed.
  const freshCustomer=await execute('customer_create',{customer_name:'QA Live lifecycle customer',mobile_number:'9876500754',solar_requirement:'Residential'});assert.equal(freshCustomer.kind,'success');
  const freshProject=await execute('project_create',{customer_name:'QA Live lifecycle project',customer_phone:'9876500755',system_capacity_kw:5});assert.equal(freshProject.kind,'success');
  const freshPo=await execute('purchase_order_save',{operation:'create',project_id:freshProject.record_id,vendor_name:'QA Live lifecycle vendor',items:[{name:'QA panel',quantity:1,unit_price:100,unit:'Nos'}]});assert.equal(freshPo.kind,'success');
  const freshInvoice=await execute('invoice_draft',{customer_name:'QA Live lifecycle invoice',customer_phone:'9876500756',customer_type:'Residential',invoice_date:'2026-12-18',base_amount:100,installation_amount:0,discount_amount:0,subsidy_amount:0,gst_mode:'none',gst_rate:0});assert.equal(freshInvoice.kind,'success');
  const verify=require('./solopsAiLiveCapability.cjs');
  const results=await verify(req,{
   report_workspace:{view:'saved'},
   saved_report_change:{operation:'save',name:'QA Live report definition',config:{dataset:'leads',mode:'records'}},
   customer_recycle_view:{view:'impact',id:freshCustomer.record_id},
   customer_archive:{id:freshCustomer.record_id},
   project_archive:{id:freshProject.record_id},
   purchase_order_archive:{id:freshPo.record_id},
   invoice_draft_remove:{id:freshInvoice.record_id},
   collection_bulk_action:{action:'reminder',ids:[freshCustomer.record_id]},
   meeting_delivery_retry:{id:eventId}
  },'report-lifecycle-admin');
  results.push(...await verify(manager,{manager_company_overview:{}},'report-lifecycle-manager'));
  require('node:fs').writeFileSync(require('node:path').resolve(__dirname,'../../../.tmp/solops-ai/report-lifecycle-live.json'),JSON.stringify({synthetic_only:true,write_previews_not_confirmed:true,results},null,2));
  assert.equal(results.length,10);ok(results.every(row=>row.passed&&row.exact_arguments),'All ten approved report/lifecycle capabilities preserve exact live synthetic arguments');
 }
 require('node:fs').writeFileSync(require('node:path').resolve(__dirname,'../../../.tmp/solops-ai/report-lifecycle-actual.json'),JSON.stringify({synthetic_only:true,live_provider:false,registered_capabilities:10,actual_http_source_execution:true,checks:lifecycleChecks,tool_names:['report_workspace','saved_report_change','customer_recycle_view','customer_archive','project_archive','purchase_order_archive','invoice_draft_remove','collection_bulk_action','manager_company_overview','meeting_delivery_retry']},null,2));
};
