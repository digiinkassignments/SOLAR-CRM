'use strict';
// Actual isolated CRM source operations, without model inference or message delivery.
module.exports=async({db,req,chat,executor,execute,ok:baseOk,seed})=>{
 const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),agent=require('../../services/solopsAi/agent');let checks=0;
 const ok=(condition,label)=>{baseOk(condition,label);checks++;};
 const read=async(name,args)=>{const result=await executor.prepare(req,chat,name,args);assert.equal(result.kind,'data',JSON.stringify(result));return result;};
 const lead=await execute('lead_create',{customer_name:'QA Dependent Customer',mobile_number:'9876500881',solar_requirement:'Commercial',next_action:'Call customer',next_follow_up_date:'2027-01-03',next_follow_up_time:'11:00'});assert.equal(lead.kind,'success');
 // Arrange an actual existing converted customer via the original conversion
 // business service; the workflow under test starts with finding this customer.
 await require('../../models/customerModel').createOrLinkCustomerFromLead(lead.record_id,req.user.id,db);
 const customerList=await read('customers_search',{search:'QA Dependent Customer'});const customer=customerList.data.data.find(row=>row.customer_name==='QA Dependent Customer');ok(!!customer,'Customer search returns original converted record');
 ok(Number(customer.lead_id)===lead.record_id,'Found customer carries actual linked lead ID');
 const quoteArgs={lead_id:Number(customer.lead_id),customer_name:customer.customer_name,customer_phone:customer.mobile_number,customer_type:'Commercial',system_capacity_kw:5,base_price:1000,structure_installation_cost:0,discount_amount:0,subsidy_amount:0,gst_mode:'solar_composite',gst_rate:13.8};
 const blockedPreview=await executor.prepare(req,chat,'quotation_draft',quoteArgs);assert.equal(blockedPreview.kind,'confirmation');
 const blockedQuote=await executor.confirm(req,chat,blockedPreview.id,blockedPreview.payload_hash,false);ok(blockedQuote.kind==='validation_error'&&/Qualify the lead/.test(blockedQuote.message),'Actual source qualification gate blocks premature quotation');
 const [[blockedCount]]=await db.query('SELECT COUNT(*) n FROM quotations WHERE lead_id=?',[lead.record_id]);ok(Number(blockedCount.n)===0,'Failed dependent step leaves no quotation');
 const qualified=await execute('lead_status',{id:lead.record_id,status:'Qualified',remark:'Synthetic QA: customer qualification verified by user'});ok(qualified.kind==='success','Recovery uses actual authorized lead qualification transition');
 const quotePreview=await executor.prepare(req,chat,'quotation_draft',quoteArgs);ok(quotePreview.kind==='confirmation','Dependent quotation waits for explicit user confirmation');
 const [[before]]=await db.query('SELECT COUNT(*) n FROM quotations WHERE lead_id=?',[lead.record_id]);ok(Number(before.n)===0,'Unconfirmed quotation has no persisted record');
 const quote=await executor.confirm(req,chat,quotePreview.id,quotePreview.payload_hash,false);ok(quote.kind==='success','Dependent quotation source write actually succeeds: '+JSON.stringify(quote));
 const [[savedQuote]]=await db.query('SELECT id,lead_id,customer_name,base_price,status FROM quotations WHERE id=?',[quote.record_id]);ok(Number(savedQuote.lead_id)===lead.record_id&&savedQuote.customer_name===customer.customer_name&&Number(savedQuote.base_price)===1000&&savedQuote.status==='Draft','Saved draft preserves actual searched association and explicit price');
 const replay=await executor.confirm(req,chat,quotePreview.id,quotePreview.payload_hash,false);ok(replay.kind==='already_executed','Confirmed dependent quotation cannot duplicate on retry');
 const [[quoteCount]]=await db.query('SELECT COUNT(*) n FROM quotations WHERE lead_id=?',[lead.record_id]);ok(Number(quoteCount.n)===1,'One actual quotation after retry');
 const cancelPreview=await executor.prepare(req,chat,'quotation_draft',quoteArgs);ok(cancelPreview.kind==='confirmation','Another intended quotation is reviewable before cancellation');
 await require('../../services/solopsAi/pendingForm').apply(req,chat,{operation:'cancel'});
 await assert.rejects(()=>executor.confirm(req,chat,cancelPreview.id,cancelPreview.payload_hash,false),error=>error.status===409);ok(true,'User cancellation invalidates dependent quotation confirmation');
 const [[cancelCount]]=await db.query('SELECT COUNT(*) n FROM quotations WHERE lead_id=?',[lead.record_id]);ok(Number(cancelCount.n)===1,'Cancelled dependent write has no side effect on completed first draft');
 // Arrange a historical opening balance, then retrieve through the real ledger.
 await require('../../services/customerOpening').ensure(db);
 const [[opening]]=await db.query('SELECT customer_id FROM customer_opening_records WHERE customer_id=?',[customer.id]);
 if(!opening){const created=await execute('customer_create',{customer_name:'QA Dependent Payment',mobile_number:'9876500882',solar_requirement:'Residential'});assert.equal(created.kind,'success');customer.paymentId=created.record_id;}else customer.paymentId=customer.id;
 await db.query("UPDATE customer_opening_records SET invoice_amount=1234,amount_paid=0,loan_disbursed_amount=0,due_date='2026-01-01',invoice_reference='QA Dependent Opening' WHERE customer_id=?",[customer.paymentId]);
 const [[paymentCustomer]]=await db.query('SELECT customer_name FROM customers WHERE id=?',[customer.paymentId]);
 const pending=await read('collections_directory',{search:paymentCustomer.customer_name,balance:'outstanding'});
 const pendingRows=pending.data.data?.rows||pending.data.data?.customers||pending.data.data;
 const pendingRow=Array.isArray(pendingRows)?pendingRows.find(row=>Number(row.id)===Number(customer.paymentId)):null;ok(!!pendingRow,'Pending balance found through actual collection directory');
 ok(Number(pendingRow.ledger.balance_due)===1234,'Outstanding amount comes from real source ledger');
 const [[moneyBefore]]=await db.query('SELECT amount_paid FROM customer_opening_records WHERE customer_id=?',[customer.paymentId]);
 const reminder=await execute('collection_bulk_action',{action:'reminder',ids:[Number(pendingRow.id)]});ok(reminder.kind==='success'&&JSON.stringify(reminder).includes('wa.me'),'Pending-payment workflow creates actual reminder links only');
 const [[moneyAfter]]=await db.query('SELECT amount_paid FROM customer_opening_records WHERE customer_id=?',[customer.paymentId]);ok(String(moneyBefore.amount_paid)===String(moneyAfter.amount_paid),'Reminder does not pretend money received');
 const [[openingPaid]]=await db.query('SELECT amount_paid FROM customer_opening_records WHERE customer_id=?',[customer.paymentId]);ok(Number(openingPaid.amount_paid)===0,'No opening-balance payment is synthesized');
 // Seed two explicit historical sales observations, aggregate through the source
 // report engine, and build a chart only from the exact verified result.
 const reportPrefix='QA Dependent Monthly';
 for(const [index,date,amount]of [[1,'2026-07-15',1200],[2,'2026-08-15',1700]])await seed('leads',{id:880000+index,customer_name:reportPrefix+' '+index,mobile_number:'987650089'+index,status:'Won',quotation_amount:amount,created_at:date,is_deleted:0,created_by:req.user.id});
 const report=await read('report_query',{dataset:'leads',mode:'summary',from:'2026-07-01',to:'2026-08-31',dateField:'created_at',groups:[{field:'created_at',interval:'month'}],metrics:[{op:'sum',field:'quotation_amount'}],filters:[{field:'customer_name',op:'contains',value:reportPrefix},{field:'status',op:'eq',value:'Won'}],direction:'asc'});
 ok(report.data.data.rows.length===2,'Monthly source report returns both historical sales months');
 const [actualMonthly]=await db.query("SELECT DATE_FORMAT(created_at,'%Y-%m') month,SUM(quotation_amount) amount FROM leads WHERE customer_name LIKE ? AND status='Won' GROUP BY DATE_FORMAT(created_at,'%Y-%m') ORDER BY month",[reportPrefix+'%']);
 ok(JSON.stringify(report.data.data.rows.map(row=>[row.g0,Number(row.m0)]))===JSON.stringify(actualMonthly.map(row=>[row.month,Number(row.amount)])),'Monthly aggregated amounts independently match persisted SQL values');
 const chart=agent.chart({result_index:0,array_path:'data.rows',label:'g0',value:'m0',type:'bar',title:'QA actual monthly sales'},[report]);ok(chart.kind==='chart'&&chart.source==='report_query','Chart binds to verified source tool');
 ok(JSON.stringify(chart.data)===JSON.stringify(actualMonthly.map(row=>({label:row.month,value:Number(row.amount)}))),'Chart preserves exact actual month labels and numbers');
 assert.throws(()=>agent.chart({result_index:0,array_path:'data.rows',label:'g0',value:'invented',type:'bar',title:'Invalid'},[report]));ok(true,'Chart refuses a fabricated numeric field');
 const project=await execute('project_create',{customer_name:'QA Dependent Delayed',customer_phone:'9876500883',system_capacity_kw:5,installation_start_date:'2026-01-01',installation_end_date:'2026-01-02',assigned_to:4});ok(project.kind==='success','Project fixture created by actual source service with responsible engineer');
 const delayed=await read('report_query',{dataset:'projects',mode:'records',columns:['id','customer_name','installation_end_date','assigned_to','completion_date'],filters:[{field:'customer_name',op:'eq',value:'QA Dependent Delayed'},{field:'installation_end_date',op:'lt',value:'2026-12-18'},{field:'completion_date',op:'empty'}]});
 const delayedRow=delayed.data.data.rows.find(row=>Number(row.id)===project.record_id);ok(!!delayedRow&&Number(delayedRow.assigned_to)===4,'Delayed source query retains actual responsible employee ID');
 const detail=await read('project_get',{id:Number(delayedRow.id)});const [[engineer]]=await db.query('SELECT full_name FROM users WHERE id=?',[delayedRow.assigned_to]);ok(detail.data.data.assigned_to_name===engineer.full_name,'Project detail resolves responsible employee through original JOIN');
 const [[projectSaved]]=await db.query('SELECT completion_date,assigned_to FROM projects WHERE id=?',[project.record_id]);ok(projectSaved.completion_date===null&&Number(projectSaved.assigned_to)===4,'Reporting does not falsely complete or reassign delayed work');
 fs.writeFileSync(path.join(__dirname,'../../../.tmp/solops-ai/dependent-source-acceptance.json'),JSON.stringify({synthetic_only:true,provider_inference:false,checks,workflows:['find customer -> confirmed quotation draft -> exact read-back/replay','outstanding payments -> reminder links only','monthly source aggregation -> verified chart','delayed projects -> responsible employee'],quotation_id:quote.record_id,customer_id:customer.id,delayed_project_id:project.record_id},null,2));
 console.log('DEPENDENT_SOURCE_PASS '+checks);
 if(process.env.RUN_SOLOPS_AI_DEPENDENT_LIVE==='1'){const reports=await require('./solopsAiDependentLive.cjs')(req,{monthlyPrefix:reportPrefix,monthlyValues:actualMonthly,projectId:project.record_id,paymentCustomerId:Number(customer.paymentId),paymentCustomerName:paymentCustomer.customer_name});baseOk(reports.length===(process.env.RUN_SOLOPS_AI_DEPENDENT_CASES?process.env.RUN_SOLOPS_AI_DEPENDENT_CASES.split(',').length:3)&&reports.every(report=>report.passed),'Three live dependent workflows use actual synthetic source results and explicit confirmation');console.log('DEPENDENT_LIVE_PASS '+reports.length);}
};
