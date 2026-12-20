'use strict';
// Invoked inside the existing unique-schema API fixture. No provider/network delivery.
module.exports=async({db,req,chat,executor,execute,ok,seed})=>{
 const assert=require('node:assert/strict');
 const saved=await execute('customer_create',{customer_name:'QA Finance Completion',mobile_number:'9876500731',solar_requirement:'Residential'});
 assert.equal(saved.kind,'success',JSON.stringify(saved));const customerId=saved.record_id;
 const [[customer]]=await db.query('SELECT * FROM customers WHERE id=?',[customerId]);
 const read=async(name,args)=>{const r=await executor.prepare(req,chat,name,args);assert.equal(r.kind,'data',JSON.stringify(r));return r;};
 await read('collections_directory',{search:'QA Finance Completion',balance:'outstanding'});ok(true,'Collection directory actual source SQL');
 for(const args of [{action:'note',note:'QA contacted'},{action:'promise',note:'QA promise',promised_date:'2027-01-30'},{action:'assign',owner_id:1},{action:'reminder'},{action:'done'}]){const r=await execute('collection_followup',{id:customerId,...args});assert.equal(r.kind,'success',JSON.stringify(r));ok(true,'Actual collection '+args.action);}
 await require('../../services/customerOpening').ensure(db);
 // Customer creation already initializes its opening record. Seed this isolated
 // scenario's balance without inserting a second row for the same customer.
 await db.query("UPDATE customer_opening_records SET invoice_amount=1000,amount_paid=0,loan_disbursed_amount=0,due_date='2027-01-20',invoice_reference='QA Opening' WHERE customer_id=?",[customerId]);
 assert.equal((await execute('collection_due_date',{id:customerId,record_key:'opening',due_date:'2027-01-21'})).kind,'success');ok(true,'Opening ledger due date actual update');
 const receipt=await execute('collection_receipt',{id:customerId,record_key:'opening',amount:100,payment_date:'2026-12-18',payment_mode:'Cash',reference_number:'QA actual receipt'});assert.equal(receipt.kind,'success',JSON.stringify(receipt));
 const [[opening]]=await db.query('SELECT amount_paid,due_date FROM customer_opening_records WHERE customer_id=?',[customerId]);assert.equal(Number(opening.amount_paid),100);ok(true,'Collection receipt actually persisted opening amount');
 assert.equal((await execute('collection_alert_settings',{refund_alert_days:17})).kind,'success');const [[settings]]=await db.query('SELECT refund_alert_days FROM customer_collection_settings WHERE id=1');assert.equal(settings.refund_alert_days,17);ok(true,'Refund age actual setting update');
 // Exercise the real administrator acknowledgement service in this disposable
 // tenant; never weaken the invoice GST gate for a test.
 const gstRules=require('../../services/customerTypeGstRules');
 const residential=(await gstRules.list(db)).find(row=>row.customer_type==='Residential');
 if(!residential.enabled)await gstRules.update(db,'Residential',{version:residential.version,gst_applicable:false,ca_confirmed:true,acknowledgement_name:'Synthetic QA Administrator',reason:'Isolated synthetic invoice fixture'},req.user);
 const args={customer_name:'QA Finance Invoice',customer_phone:'9876500731',customer_type:'Residential',invoice_date:'2026-12-18',base_amount:1000,installation_amount:0,discount_amount:0,subsidy_amount:0,gst_mode:'none',gst_rate:0};
 await read('invoice_calculation_preview',args);ok(true,'Invoice calculation actual service without persistence');
 const invoice=await execute('invoice_draft',{...args,customer_id:customerId,...(customer.lead_id?{lead_id:customer.lead_id}:{})});assert.equal(invoice.kind,'success');const invoiceId=invoice.record_id;
 const [[before]]=await db.query('SELECT billing_version FROM invoices WHERE id=?',[invoiceId]);assert.equal((await execute('invoice_draft_update',{id:invoiceId,expected_version:Number(before.billing_version),notes:'QA edited invoice'})).kind,'success');const [[edited]]=await db.query('SELECT notes,billing_version FROM invoices WHERE id=?',[invoiceId]);assert.equal(edited.notes,'QA edited invoice');ok(true,'Draft update actual versioned persistence');
 const stale=await execute('invoice_draft_update',{id:invoiceId,expected_version:Number(before.billing_version),notes:'Stale'});assert.equal(stale.kind,'validation_error');ok(true,'Stale draft update source rejects');
 const billing=await require('../../services/invoiceBilling').settings(db,req.user);assert.equal((await execute('invoice_document_title',{version:Number(billing.version),non_gst_title:'Bill of Supply'})).kind,'success');ok(true,'Versioned document title source update');
 const staleTitle=await execute('invoice_document_title',{version:Number(billing.version),non_gst_title:'Invoice'});assert.equal(staleTitle.kind,'validation_error');ok(true,'Stale billing setting source rejects');
 assert.equal((await execute('quotation_equipment_limits',{inverter_ratio_min:.85,inverter_ratio_max:1.6})).kind,'success');const ratio=await require('../../services/quotationEquipmentSettings').read(db);assert.equal(Number(ratio.inverter_ratio_min),.85);ok(true,'Quotation equipment defaults actual source update');
 assert.equal((await execute('quotation_equipment_limits',{inverter_ratio_min:2,inverter_ratio_max:1})).kind,'validation_error');ok(true,'Invalid equipment limits source rejects');
 const loan=await execute('loan_create',{customer_id:customerId,bank_name:'QA Bank',loan_amount_applied:1000});assert.equal(loan.kind,'success',JSON.stringify(loan));
 const [[qaLead]]=await db.query('SELECT id FROM leads WHERE is_deleted=0 ORDER BY id LIMIT 1');await db.query('UPDATE solar_loans SET lead_id=? WHERE id=?',[qaLead.id,loan.record_id]);
 await read('loan_workspace',{view:'summary'});await read('loan_workspace',{view:'lead',leadId:qaLead.id});await read('loan_workspace',{view:'project',projectId:2147483000});ok(true,'Loan related and statistics actual source SQL');
 const denied={...req,user:{id:3,role_id:3}},deniedChat=await require('../../services/solopsAi/store').create(denied);for(const name of ['collection_receipt','invoice_draft_update','invoice_document_title','quotation_equipment_limits','loan_workspace']){await assert.rejects(()=>executor.prepare(denied,deniedChat.id,name,{}),e=>e.status===403);ok(true,'Financial role guard '+name);}
 if(process.env.RUN_SOLOPS_AI_FINANCE_LIVE==='1'){
  const currentBilling=await require('../../services/invoiceBilling').settings(db,req.user);
  const results=await require('./solopsAiLiveCapability.cjs')(req,{
   loan_workspace:{view:'lead',leadId:qaLead.id},
   collections_directory:{search:'QA Finance Completion',balance:'outstanding'},
   collection_followup:{id:customerId,action:'note',note:'QA synthetic collection conversation'},
   collection_receipt:{id:customerId,record_key:'opening',amount:50,payment_date:'2026-12-18',payment_mode:'Cash'},
   collection_due_date:{id:customerId,record_key:'opening',due_date:'2027-01-22'},
   collection_alert_settings:{refund_alert_days:18},
   invoice_draft_update:{id:invoiceId,expected_version:Number(edited.billing_version),notes:'QA synthetic preview only'},
   invoice_calculation_preview:args,
   invoice_document_title:{version:Number(currentBilling.version),non_gst_title:'Invoice'},
   quotation_equipment_limits:{inverter_ratio_min:.9,inverter_ratio_max:1.5}
  },'finance-completion');
  assert(results.every(row=>row.passed),'All ten approved finance live cases must return source data or unconfirmed previews');
 }
};

