'use strict';
// Opt-in inference against isolated synthetic source data. Never enable production
// disclosure flags. All writes stop at a preview until this explicit QA actor confirms.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
module.exports=async function dependentLive(req,fixture){
 const agent=require('../../services/solopsAi/agent'),provider=require('../../services/solopsAi/provider'),store=require('../../services/solopsAi/store'),executor=require('../../services/solopsAi/executor'),{registry}=require('../../services/solopsAi/registry'),approved=require('./solopsAiApprovedMetadata.cjs').approved;
 const values=require('dotenv').parse(fs.readFileSync(path.resolve(__dirname,'../../.env')));for(const key of ['GEMINI_API_KEY','GEMINI_MODEL'])process.env[key]=values[key]||'';
 const [[actor]]=await req.db.query('SELECT id,full_name,email FROM users WHERE id=?',[req.user.id]);
 const reports=[],output=path.resolve(__dirname,'../../../.tmp/solops-ai/dependent-workflows-live.json');
 const scenarios=[
  {name:'monthly_sales_verified_chart',allowed:['reports_catalogue','report_query'],helpers:['plan_workflow','display_chart'],message:`Synthetic QA only: Compare July and August 2026 sales quotation amounts for Won leads whose customer name contains exactly "${fixture.monthlyPrefix}". Use the actual source report engine, group created_at by month and sum quotation_amount over 2026-07-01 through 2026-08-31. Show a bar chart using only the verified returned month labels and numeric totals; never fabricate chart values.`,verify:async(result,calls)=>{
   const source=result.results.find(row=>row.kind==='data'&&row.tool==='report_query'&&row.data?.data?.grouped),chart=result.results.find(row=>row.kind==='chart');assert(source,'Actual monthly source result required');assert(chart,'Actual verified chart required');
   const query=source.data.data.query;assert(query?.filters?.some(filter=>filter.field==='customer_name'&&filter.op==='contains'&&filter.value===fixture.monthlyPrefix),'Monthly source query preserves requested customer-name restriction');assert(query.filters.some(filter=>filter.field==='status'&&filter.op==='eq'&&filter.value==='Won'),'Monthly source query preserves Won-only restriction');assert.equal(query.from,'2026-07-01');assert.equal(query.to,'2026-08-31');
   assert.deepEqual(source.data.data.rows.map(row=>[row.g0,Number(row.m0)]),fixture.monthlyValues.map(row=>[row.month,Number(row.amount)]),'Exact persisted monthly aggregates');assert.deepEqual(chart.data,fixture.monthlyValues.map(row=>({label:row.month,value:Number(row.amount)})),'Exact chart labels/values');assert.equal(chart.source,'report_query');assert(calls.some(call=>call.name==='display_chart'),'Model selected actual chart helper');return {source_rows:source.data.data.rows.length,chart_values:chart.data,actual_business_write:false};
  }},
  {name:'delayed_projects_responsible_employee',allowed:['reports_catalogue','report_query','projects_search','project_get'],helpers:['plan_workflow'],message:'Synthetic QA only: Find the unfinished delayed project named exactly "QA Dependent Delayed", whose installation_end_date is before 2026-12-18 and completion_date is empty. Retrieve its actual project detail and show the responsible employee name from the existing CRM association. Do not infer completion, assign anyone, or guess an employee.',verify:async(result,calls)=>{
   const lookup=result.results.find(row=>row.kind==='data'&&['report_query','projects_search'].includes(row.tool));assert(lookup,'Actual delayed-project lookup required before detail');
   const lookupRows=lookup.data?.data?.rows||lookup.data?.data?.projects||[];assert(lookupRows.some(row=>Number(row.id)===fixture.projectId),'Actual lookup includes the delayed project ID');
   const detail=result.results.find(row=>row.kind==='data'&&row.tool==='project_get'&&Number(row.data?.data?.id)===fixture.projectId);assert(detail,'Actual delayed project detail required');
   const [[saved]]=await req.db.query('SELECT p.id,p.assigned_to,p.completion_date,u.full_name FROM projects p LEFT JOIN users u ON u.id=p.assigned_to WHERE p.id=?',[fixture.projectId]);assert.equal(Number(detail.data.data.assigned_to),Number(saved.assigned_to));assert.equal(detail.data.data.assigned_to_name,saved.full_name);assert.equal(saved.completion_date,null);const [[dates]]=await req.db.query("SELECT DATE_FORMAT(installation_end_date,'%Y-%m-%d') due FROM projects WHERE id=?",[fixture.projectId]);assert(dates.due<'2026-12-18','Persisted project is actually overdue');assert(calls.findIndex(call=>['report_query','projects_search'].includes(call.name))<calls.findIndex(call=>call.name==='project_get'),'Model resolves actual lookup before detail');return {project_id:saved.id,employee_id:saved.assigned_to,employee_name:saved.full_name,actual_business_write:false};
  }},
  {name:'pending_payment_reminder_draft',allowed:['collections_directory','customer_collections','collection_bulk_action'],helpers:['plan_workflow','pending_form'],message:`Synthetic QA only: Find the customer named exactly "${fixture.paymentCustomerName}" with an outstanding balance. Prepare an unsent reminder draft link for that exact returned customer using the existing reminder action. Never send email or WhatsApp, record payment, change ownership, or act on another customer. Stop at the explicit confirmation control for my review.`,verify:async(result)=>{
   const preview=result.results.find(row=>row.kind==='confirmation'&&row.tool==='collection_bulk_action');assert(preview,'Reminder must wait at real confirmation');
   const [[action]]=await req.db.query('SELECT payload_json,state FROM solops_ai_actions WHERE id=? AND owner_id=?',[preview.id,req.user.id]);assert.equal(action.state,'pending');const args=store.parse(action.payload_json).args;assert.equal(args.action,'reminder');assert.deepEqual(args.ids,[fixture.paymentCustomerId]);
   const [[before]]=await req.db.query('SELECT amount_paid FROM customer_opening_records WHERE customer_id=?',[fixture.paymentCustomerId]);assert.equal(Number(before.amount_paid),0);
   const actual=await executor.confirm(req,fixture.chatId,preview.id,preview.payload_hash,true);assert.equal(actual.kind,'success',JSON.stringify(actual));assert(JSON.stringify(actual).includes('https://wa.me/'),'Source returns a reminder draft link');
   const [[after]]=await req.db.query('SELECT amount_paid FROM customer_opening_records WHERE customer_id=?',[fixture.paymentCustomerId]);assert.equal(Number(after.amount_paid),0);
   const replay=await executor.confirm(req,fixture.chatId,preview.id,preview.payload_hash,true);assert.equal(replay.kind,'already_executed');
   return {customer_id:fixture.paymentCustomerId,explicit_test_user_confirmation:true,source_result:actual.kind,amount_paid:Number(after.amount_paid),delivery:'Unsent link only; no messaging action is allowlisted',replay:replay.kind,actual_business_write:false};
  }}
 ];
 for(const scenario of scenarios.filter(s=>!process.env.RUN_SOLOPS_AI_DEPENDENT_CASES||process.env.RUN_SOLOPS_AI_DEPENDENT_CASES.split(',').includes(s.name))){const chat=await store.create(req);fixture.chatId=chat.id;const allowed=new Set([...scenario.allowed,...scenario.helpers]),invocations=[],attempts=[];let final,error;
  for(const name of scenario.allowed){const tool=registry[name];assert(tool&&approved({name,description:tool.description,parametersJsonSchema:tool.parameters}),'Separate approval required for changed schema: '+name);}
  if(scenario.helpers.includes('pending_form')){const declaration=require('../../services/solopsAi/pendingForm').declaration;assert(approved(declaration),'Separate approval required for pending form metadata');}
  const input={request_id:crypto.randomUUID(),message:scenario.message,context:{}};
  const run=()=>provider.withSyntheticQa(req.db,actor,()=>agent.run(req,chat.id,{...input,...(attempts.length>1?{retry:true}:{})},()=>{},null,{provider:async(system,contents,declarations,signal)=>{
   const selected=declarations.filter(declaration=>allowed.has(declaration.name)).map(declaration=>{
    if(declaration.name!=='plan_workflow')return declaration;const copy=structuredClone(declaration);copy.parametersJsonSchema.properties.steps.items.properties.tool.enum=[...scenario.allowed];return copy;
   });
   const response=await provider.stream(system,contents,selected,signal);
   for(const part of response.content?.parts||[]){const call=part.functionCall;if(!call)continue;assert(allowed.has(call.name),'Out-of-scenario function blocked before agent execution');if(call.name==='plan_workflow')assert(call.args?.steps?.every(step=>scenario.allowed.includes(step.tool)),'Out-of-scenario planned operation blocked');invocations.push({name:call.name,args:call.args});}
   return response;
  }}));
  try{
   for(let attempt=0;attempt<3;attempt++){
    attempts.push({attempt:attempt+1,request_id:input.request_id});
    try{final=await run();break;}catch(failure){error=failure;attempts.at(-1).status=failure.status||null;if(![429,503].includes(failure.status)||attempt===2)throw failure;await new Promise(resolve=>setTimeout(resolve,attempt===0?2500:8000));}
   }
   assert(final,'Actual Gemini result required');assert(!final.results.some(row=>['uncertain','partial_success'].includes(row.kind)),'Uncertain or partial source execution must not be replayed');
   const evidence=await scenario.verify(final,invocations);reports.push({scenario:scenario.name,passed:true,attempts,tools:invocations.map(call=>call.name),results:final.results.map(row=>({kind:row.kind,tool:row.tool||null})),database_verified:true,evidence});
  }catch(failure){reports.push({scenario:scenario.name,passed:false,status:failure.status||null,message:failure.message,attempts,tools:invocations.map(call=>call.name),synthetic_invocations:invocations,results:final?.results?.map(row=>({kind:row.kind,tool:row.tool||null,message:row.message||null}))||[]});}
  fs.writeFileSync(output,JSON.stringify({synthetic_only:true,model:process.env.GEMINI_MODEL,real_source_services:true,source_writes_never_automatically_replayed:true,reports},null,2));
  // Never reuse failed preview capabilities in another independent scenario.
  await req.db.query("UPDATE solops_ai_actions SET state='cancelled' WHERE conversation_id=? AND owner_id=? AND state IN('draft','pending')",[chat.id,req.user.id]);
 }
 return reports;
};
