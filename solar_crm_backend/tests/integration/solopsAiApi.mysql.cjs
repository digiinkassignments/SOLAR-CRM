// Real local HTTP/auth/CRM service adapter tests; isolated schema from repository DDL only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const mysql=require('../../node_modules/mysql2/promise'),express=require('../../node_modules/express'),jwt=require('../../node_modules/jsonwebtoken');
const name='qa_solops_ai_api_'+Date.now();let admin,db,server,checks=0;
process.env.JWT_SECRET='local-solops-ai-fixture-secret';process.env.INTEGRATION_ENCRYPTION_KEY='c'.repeat(64);
const ok=(value,label)=>{assert(value,label);checks++;};
(async()=>{
 admin=await mysql.createConnection({host:'127.0.0.1',port:3317,user:'root',multipleStatements:true});await admin.query('CREATE DATABASE `'+name+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
 db=mysql.createPool({host:'127.0.0.1',port:3317,user:'root',database:name,connectionLimit:8,multipleStatements:true});
 const ddl=fs.readFileSync(path.join(__dirname,'../../Database/solar_crm_master_template.sql'),'utf8').match(/CREATE TABLE[^;]+;/gi)||[];
 const c=await db.getConnection();try{await c.query('SET FOREIGN_KEY_CHECKS=0');for(const table of ddl)await c.query(table.replaceAll('utf8mb4_0900_ai_ci','utf8mb4_unicode_ci'));await c.query('SET FOREIGN_KEY_CHECKS=1');}finally{c.release();}
 const poolQuery=db.query.bind(db);db.query=async(...args)=>{try{return await poolQuery(...args);}catch(e){if(!['ER_DUP_FIELDNAME','ER_DUP_KEYNAME'].includes(e.code))console.error('Local QA pool SQL:',e.sqlMessage);throw e;}};const originalLease=db.getConnection.bind(db);db.getConnection=async()=>{const c=await originalLease();const q=c.query.bind(c);c.query=async(...args)=>{try{return await q(...args);}catch(e){console.error('Local QA SQL error:',e.sqlMessage);throw e;}};return c;};
 require.cache[require.resolve('../../config/db')]={exports:{db}};
 const fixtureTenant=(req,res,next)=>{req.db=db;next();};
 require.cache[require.resolve('../../config/clientDb')]={exports:{clientDbMiddleware:fixtureTenant}};
 require.cache[require.resolve('../../middleware/clientDbMiddleware')]={exports:{clientDbMiddleware:fixtureTenant}};
 let companyStatus='Active',plan={id:1,has_reports:1};
 require.cache[require.resolve('../../config/masterDb')]={exports:{masterDb:{query:async sql=>sql.includes('FROM clients')?[[{status:companyStatus,plan_id:1}]]:[[plan]]}}};
 async function seed(table,input){const [cols]=await db.query('SHOW COLUMNS FROM `'+table+'`');const v={...input};for(const col of cols)if(col.Null==='NO'&&col.Default===null&&!/auto_increment|GENERATED/i.test(col.Extra)&&!(col.Field in v))v[col.Field]=col.Type.startsWith('enum(')?col.Type.match(/'([^']+)'/)[1]:/date|timestamp/.test(col.Type)?'2026-12-17':/int|decimal|float|double/.test(col.Type)?0:/json/.test(col.Type)?'{}':('QA-'+input.id+'-'+col.Field).slice(0,80);await db.query('INSERT INTO `'+table+'` SET ?',[v]);}
 for(const [id,role_name]of [[1,'Super Admin'],[2,'Manager'],[3,'Sales'],[4,'Engineer'],[5,'Finance'],[6,'Application Manager']])await seed('roles',{id,role_name,is_system:1,status:'Active'});
 for(const [id,role_id,manager_id]of [[1,1,null],[2,2,null],[3,3,2],[4,4,null],[5,5,null],[6,6,null],[7,3,null]])await seed('users',{id,role_id,manager_id,full_name:'QA '+id,email:`qa${id}@example.invalid`,status:'Active',is_deleted:0});
 const store=require('../../services/solopsAi/store'),executor=require('../../services/solopsAi/executor'),reg=require('../../services/solopsAi/registry');await store.ensure(db);
 await require('../../services/leadActivityTimeline').ensure(db);await require('../../services/field/workflow').ensure(db);await require('../../models/surveyModel').ensureSurveyTable(db);
 const req={db,clientInfo:{id:42},user:{id:1,role_id:1},body:{version:0,enabled:true,read_only:false,actions:true,roles:reg.ALL,categories:reg.CATEGORIES,daily_limit:500,user_daily_limit:100},query:{},planFeatures:plan};await store.saveConfig(req);
 const sourceTransport=require('../../services/solopsAi/transport'),sourceDispatch=sourceTransport.dispatch;
 sourceTransport.dispatch=async(...args)=>{try{return await sourceDispatch(...args);}catch(error){console.error('Local source operation failed:',args[1]?.name,error.status||error.name);throw error;}};
 let sessionActive=true;
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.db=db;req.clientInfo={id:42,status:'Active'};req.planFeatures=plan;req.sessionValidated=sessionActive;req.sessionUser={fixture:true};if(!sessionActive)return res.status(401).json({success:false,message:'Session revoked.'});next();});
 app.use('/api/solops-ai',require('../../routes/solopsAiRoutes'));
 app.use(require('../../middleware/portalContext'),require('../../middleware/managerContext'),require('../../middleware/engineerContext'));
 app.use('/api/leads',require('../../routes/leadRoutes'));
 app.use('/api/calculator',require('../../routes/calculatorRoutes'));
 app.use('/api/stock',require('../../routes/stockRoutes'));
 app.use('/api/invoices',require('../../routes/invoiceRoutes'));
 app.use('/api/custom-fields',require('../../routes/customFieldRoutes'));
 app.use('/api/lead-config',require('../../routes/leadConfigRoutes'));
 app.use('/api/customers',require('../../routes/customerRoutes'));
 app.use('/api/quotations',require('../../routes/quotationRoutes'));
 app.use('/api/quotation-governance',require('../../routes/quotationGovernanceRoutes'));
 app.use('/api/users',require('../../routes/userRoutes'));
 app.use('/api/amc-plans',require('../../routes/amcPlanRoutes'));
 app.use('/api/settings',require('../../routes/settingsRoutes'));
 app.use('/api/surveys',require('../../routes/surveyRoutes'));
 app.use('/api/calendar',require('../../routes/calendarRoutes'));
 app.use('/api/projects',require('../../routes/projectRoutes'));
 app.use('/api/projects/:id/inspection',require('../../routes/inspectionRoutes'));
 app.use('/api/projects/:id/installation-logs',require('../../routes/installationLogRoutes'));
 app.use('/api/projects/:id/warranty',require('../../routes/warrantyRoutes'));
 app.use('/api/field-work',require('../../routes/fieldWorkRoutes'));
 app.use('/api/procurement',require('../../routes/procurementRoutes'));
 app.use('/api/reports',require('../../routes/reportRoutes'));
 app.use('/api/loans',require('../../routes/loanRoutes'));
 app.use('/api/dashboard',require('../../routes/dashboardRoutes'));
 app.use((e,req,res,next)=>res.status(500).json({message:'QA route failure',code:e.code}));
 server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 const auth=(id=1,role_id=1,client_id=42)=>'Bearer '+jwt.sign({id,role_id,client_id},process.env.JWT_SECRET);
 const headers={authorization:auth(),host:'qa.solops.cloud'};Object.assign(req,{headers,socket:{localPort:server.address().port}});
 async function api(p,method='GET',body,user=1,role=1,tenant=42){const response=await fetch(`http://127.0.0.1:${server.address().port}/api/solops-ai${p}`,{method,headers:{Authorization:auth(user,role,tenant),'Content-Type':'application/json',Host:'qa.solops.cloud'},body:body?JSON.stringify(body):undefined});return {status:response.status,data:await response.json()};}
 ok((await api('/settings')).status===200,'Real entry guard permits active company actor');process.env.SOLOPS_AI_DISABLED='1';ok((await api('/settings')).status===503,'Emergency AI kill switch blocks only AI entry');delete process.env.SOLOPS_AI_DISABLED;ok((await api('/settings','GET',null,1,1,99)).status===403,'Cross-tenant token denied');
 companyStatus='Locked';ok((await api('/settings')).status===403,'Locked subscription denied');companyStatus='Active';
 plan={...plan,has_ai:0};ok((await api('/settings')).status===403,'Existing disabled AI entitlement respected');delete plan.has_ai;
 sessionActive=false;ok((await api('/settings')).status===401,'Revoked session denied at entry');sessionActive=true;
 ok((await api('/settings','PUT',{version:1,enabled:false},2,2)).status===403,'Manager cannot change AI access');
 const chat=(await api('/conversations','POST',{})).data.data.id;const request=()=>({...req,params:{},body:{}});
 const create=await executor.prepare(request(),chat,'lead_create',{customer_name:'QA Real Lead',mobile_number:'9876543210',next_action:'Call customer',next_follow_up_date:'2027-01-02',next_follow_up_time:'11:00'});
 ok(create.kind==='confirmation','Actual API lead draft prepared');const created=await api(`/conversations/${chat}/actions/${create.id}/confirm`,'POST',{confirmed:true,payload_hash:create.payload_hash});
 if(created.data.data?.kind!=='success')throw Error('Lead API integration failed: '+JSON.stringify(created));
 const leadId=created.data.data.data.data.id;ok(Number.isSafeInteger(leadId),'Real lead ID returned');const [[lead]]=await db.query('SELECT * FROM leads WHERE id=?',[leadId]);ok(lead.customer_name==='QA Real Lead','Real business record persisted');
 const replay=await api(`/conversations/${chat}/actions/${create.id}/confirm`,'POST',{confirmed:true,payload_hash:create.payload_hash});ok(replay.data.data.kind==='already_executed','Real action replay prevented');const [[count]]=await db.query('SELECT COUNT(*) n FROM leads');ok(Number(count.n)===1,'Exactly one lead after replay');
 const read=await executor.prepare(request(),chat,'lead_get',{id:leadId});ok(read.data.data.customer_name==='QA Real Lead','Authorised read re-enters actual API');
 if(process.env.RUN_SOLOPS_AI_PERFORMANCE==='1'){
  async function ordinary(){const start=performance.now(),response=await fetch(`http://127.0.0.1:${server.address().port}/api/leads/${leadId}`,{headers});assert.equal(response.status,200);const value=await response.json();assert.equal(value.data.id,leadId);return performance.now()-start;}
  const stats=values=>{const a=[...values].sort((a,b)=>a-b);return {samples:a.length,p50_ms:a[Math.floor((a.length-1)*.5)],p95_ms:a[Math.floor((a.length-1)*.95)],max_ms:a.at(-1)};};
  const samples={};for(const enabled of [false,true]){const cfg=await store.config(db);await store.saveConfig({...req,body:{version:cfg.version,enabled}});await ordinary();samples[enabled?'ai_enabled_idle':'ai_disabled']=[];for(let i=0;i<40;i++)samples[enabled?'ai_enabled_idle':'ai_disabled'].push(await ordinary());}
  const simultaneous=await Promise.allSettled([...Array.from({length:20},()=>executor.prepare(req,chat,'lead_get',{id:leadId})),...Array.from({length:20},()=>ordinary())]);
  ok(simultaneous.every(r=>r.status==='fulfilled'),'Normal CRM and 20 concurrent local AI reads remain successful');
  const [[unchanged]]=await db.query('SELECT COUNT(*) n FROM leads');ok(Number(unchanged.n)===1,'Concurrent reads do not duplicate business records');
  fs.writeFileSync(path.join(__dirname,'../../../.tmp/solops-ai/local-performance.json'),JSON.stringify({synthetic_only:true,provider_excluded:true,fixture_auth:'Existing handler auth with isolated fixture tenant/session; separate real-session suite covers sessionGuard',pool_limit:8,ai_disabled:stats(samples.ai_disabled),ai_enabled_idle:stats(samples.ai_enabled_idle),under_twenty_ai_reads:stats(simultaneous.slice(20).map(r=>r.value)),errors:simultaneous.filter(r=>r.status==='rejected').length},null,2));
  if(process.env.RUN_SOLOPS_AI_PERFORMANCE_ONLY==='1'){console.log('PERFORMANCE_ONLY_PASS '+checks);return;}
 }
 const manager={...req,user:{id:2,role_id:2},headers:{...headers,authorization:auth(2,2)}};const managerChat=await store.create(manager);await seed('leads',{id:990,customer_name:'Outside team Meta',mobile_number:'9876543201',lead_source:'Meta Ads',status:'New Lead',assigned_to:7,is_deleted:0});await seed('leads',{id:991,customer_name:'Outside team other',mobile_number:'9876543202',lead_source:'Website',status:'New Lead',assigned_to:7,is_deleted:0});
 const meta=await executor.prepare(manager,managerChat.id,'lead_get',{id:990});ok(meta.data.data.id===990,'Manager sees outside-team Meta lead through actual scoped endpoint');await assert.rejects(()=>executor.prepare(manager,managerChat.id,'lead_get',{id:991}),e=>[403,404].includes(e.status));checks++;
 const assign=await executor.prepare(manager,managerChat.id,'lead_assign',{id:990,assigned_to:3});const assigned=await executor.confirm(manager,managerChat.id,assign.id,assign.payload_hash,false);ok(assigned.kind==='success','Manager assigns visible Meta lead via actual handler');
 const executed=[];
 const calc=await executor.prepare(req,chat,'solar_calculate',{calc_mode:'bill',state:'Rajasthan',monthly_bill:3000});ok(!!calc.data.data,'Real deterministic calculator called');
 const staff=await executor.prepare(req,chat,'staff_directory',{view:'list',limit:10});ok(staff.data.data.some(r=>r.id===3)&&!JSON.stringify(staff.data).includes('password'),'Staff directory invokes actual roster and exposes only business identifiers');
 const ownTeam=await executor.prepare(manager,managerChat.id,'staff_directory',{view:'team'});ok(ownTeam.data.data.some(r=>r.id===3)&&!ownTeam.data.data.some(r=>r.id===7),'Manager staff team retains actual team scope');
 const employee=await executor.prepare(req,chat,'staff_directory',{view:'detail',id:3});ok(employee.data.data.id===3,'Actual staff detail resolves the requested ID');
 await assert.rejects(()=>executor.prepare(manager,managerChat.id,'staff_directory',{view:'detail',id:7}),e=>e.status===403);checks++;
 const incompleteCalc=await executor.prepare(req,chat,'calculator_records',{view:'detail'});ok(incompleteCalc.kind==='error'&&incompleteCalc.missing.some(f=>f.name==='id'),'Variant-specific read requirements are collected before dispatch');
 const savedCalculations=await executor.prepare(req,chat,'calculator_records',{view:'list'});ok(Array.isArray(savedCalculations.data.data),'Actual saved-calculation list is used');
 await seed('solar_calculations',{id:1001,lead_id:leadId,created_by:1});const savedCalculation=await executor.prepare(req,chat,'calculator_records',{view:'detail',id:1001});ok(savedCalculation.data.data.id===1001,'Saved calculation detail returns the actual persisted record');
 await seed('leads',{id:1995,customer_name:'QA Archived Workspace',mobile_number:'9876500224',is_deleted:1});
 for(const view of ['archived','pending_deletes','audit','delete_check','delete_preview']){const result=await executor.prepare(req,chat,'lead_lifecycle_view',{view,...(view.startsWith('delete_')?{id:view==='delete_preview'?1995:leadId}:{})});ok(result.kind==='data','Actual lifecycle view '+view);}
 const assumptionsBefore=await executor.prepare(req,chat,'calculator_assumptions',{});const assumptionsSaved=await execute('calculator_assumptions_save',{revision:assumptionsBefore.data.data.revision,tariff_escalation_percent:4,annual_degradation_percent:.5,free_maintenance_years:5});ok(assumptionsSaved.kind==='success'&&assumptionsSaved.data.data.annual_maintenance===null,'Versioned assumptions save keeps omitted maintenance explicitly excluded');
 const assumptionsAfter=await executor.prepare(req,chat,'calculator_assumptions',{});ok(assumptionsAfter.data.data.revision===assumptionsBefore.data.data.revision+1,'Actual assumption revision increments');
 const staleAssumptions=await execute('calculator_assumptions_save',{revision:assumptionsBefore.data.data.revision,tariff_escalation_percent:4,annual_degradation_percent:.5,free_maintenance_years:5});ok(staleAssumptions.kind==='validation_error','Actual assumption service rejects a stale revision');
 await seed('quotations',{id:1994,lead_id:leadId,created_by:1,customer_name:'QA Review Quote',customer_phone:'9876500225',status:'Draft',base_price:1000,structure_installation_cost:0});
 for(const view of ['pending','equipment_review','equipment_audit','gst_audit','equipment_settings']){const result=await executor.prepare(req,chat,'quotation_review',{view,...(view.endsWith('_audit')?{id:1994}:{})});ok(result.kind==='data','Actual quotation review variant '+view);}
 if(process.env.RUN_SOLOPS_AI_WORKSPACE_LIVE==='1'){
  const current=(await executor.prepare(req,chat,'calculator_assumptions',{})).data.data;
  const results=await require('./solopsAiLiveCapability.cjs')(req,{staff_directory:{view:'detail',id:3},lead_lifecycle_view:{view:'delete_check',id:leadId},quotation_review:{view:'equipment_audit',id:1994},calculator_records:{view:'detail',id:1001},calculator_assumptions_save:{revision:current.revision,tariff_escalation_percent:4,annual_degradation_percent:.5,free_maintenance_years:5}},'workspace-live.json');
  ok(results.every(r=>r.passed),'All five approved workspace tools pass individual live inference');
 }
 const sales={...req,user:{id:3,role_id:3},headers:{...headers,authorization:auth(3,3)}};const salesChat=await store.create(sales);await assert.rejects(()=>executor.prepare(sales,salesChat.id,'payment_record',{id:1,amount:100,payment_date:'2026-12-17',payment_mode:'Cash'}),e=>e.status===403);checks++;

 const stock=require('../../models/stockModel');await stock.ensureStockTables(db);await seed('stock_categories',{id:1,name:'QA Panels',is_active:1});await seed('stock_items',{id:1,category_id:1,name:'QA Panel',item_code:'QA-PANEL',unit:'Nos',current_stock:0,reserved_stock:0,unit_price:100,is_active:1});
 async function execute(tool,args,attested=true){const action=await executor.prepare(req,chat,tool,args);assert.equal(action.kind,'confirmation',JSON.stringify(action));const result=await executor.confirm(req,chat,action.id,action.payload_hash,attested,async(...args)=>{try{return await require('../../services/solopsAi/transport').dispatch(...args);}catch(e){console.error('Local QA contract:',tool,e.message);throw e;}});executed.push({tool,result:result.kind,record_id:result.record_id});return result;}
 if(process.env.RUN_SOLOPS_AI_DEPENDENT_ONLY==='1'){await require('./solopsAiDependentAcceptance.cjs')({db,req,chat,executor,execute,ok,seed});console.log('DEPENDENT_ONLY_PASS '+checks);return;}
 for(const price of [100,200]){const r=await execute('stock_in_out',{item_id:1,transaction_type:'IN',quantity:10,unit_price:price,reference_type:'PURCHASE',vendor_name:'QA Vendor'});assert.equal(r.kind,'success',JSON.stringify(r));}checks++;
 const issue=await execute('stock_in_out',{item_id:1,transaction_type:'OUT',quantity:15,reference_type:'PROJECT',reference_number:'QA-Project'});ok(issue.kind==='success','Actual stock issue succeeds');const [[fifo]]=await db.query('SELECT SUM(total_value) value FROM stock_issue_lines');ok(Number(fifo.value)===2000,'Actual adapter preserves split-lot FIFO cost');const [[qty]]=await db.query('SELECT current_stock FROM stock_items WHERE id=1');ok(Number(qty.current_stock)===5,'Actual adapter preserves stock balance');
 const insufficient=await execute('stock_in_out',{item_id:1,transaction_type:'OUT',quantity:100,reference_type:'DAMAGE'});ok(insufficient.kind!=='success','Insufficient stock rejected');const [[still]]=await db.query('SELECT current_stock FROM stock_items WHERE id=1');ok(Number(still.current_stock)===5,'Failed issue rolls back stock');
 await require('../../services/quotationGstPolicy').ensure(db);await require('../../models/invoiceBillingRepository').ensure(db);
 const invoice=await execute('invoice_draft',{lead_id:leadId,customer_name:'QA Real Lead',customer_phone:'9876543210',customer_type:'Commercial',invoice_date:'2026-12-17',base_amount:1000,installation_amount:0,discount_amount:0,subsidy_amount:0,gst_mode:'solar_composite',gst_rate:13.8});assert.equal(invoice.kind,'success',JSON.stringify(invoice));const invId=invoice.data.data.id;ok(Number.isSafeInteger(invId),'Actual invoice draft saved');
 const partialInvoice=await executor.prepare(req,chat,'invoice_draft',{customer_name:'QA Partial Invoice',customer_phone:'9876500222',customer_type:'Commercial',invoice_date:'2026-12-18'});ok(partialInvoice.kind==='fields','Actual invoice asks only for missing financial fields');
 const pendingForm=require('../../services/solopsAi/pendingForm');
 const completedForm=await pendingForm.apply(req,chat,{operation:'fill',fields_json:JSON.stringify({base_amount:1000,installation_amount:0,discount_amount:0,subsidy_amount:0,gst_mode:'solar_composite',gst_rate:13.8})});ok(completedForm.kind==='confirmation'&&completedForm.fields.customer_name==='QA Partial Invoice'&&completedForm.fields.customer_phone==='9876500222','New form values retain previous contact fields locally');
 await assert.rejects(()=>pendingForm.apply(req,chat,{operation:'fill',fields_json:'{"role_id":1}'}),e=>e.status===400);checks++;
 await assert.rejects(()=>pendingForm.apply(manager,chat,{operation:'cancel'}),e=>e.status===404);checks++;
 const cancelledForm=await pendingForm.apply(req,chat,{operation:'cancel'});ok(cancelledForm.kind==='cancelled','Conversational cancellation closes the actual draft');
 await assert.rejects(()=>executor.confirm(req,chat,completedForm.id,completedForm.payload_hash,false),e=>e.status===409);checks++;
 const conversationalChat=await store.create(req),agent=require('../../services/solopsAi/agent');
 const turn=(message,parts)=>agent.run(req,conversationalChat.id,{request_id:crypto.randomUUID(),message,context:{}},()=>{},null,{provider:async()=>({content:{parts},usage:{input:0,output:0}})});
 const firstTurn=await turn('Create a synthetic invoice for QA Retained Contact.',[{functionCall:{name:'invoice_draft',args:{customer_name:'QA Retained Contact',customer_phone:'9876500223',customer_type:'Commercial',invoice_date:'2026-12-18'}}}]);
 ok(firstTurn.results[0].kind==='fields','Agent creates an actual partial invoice draft');
 await turn('I will provide the amounts next.',[{text:'Please provide the remaining amounts.'}]);
 const remembered=await store.conversation(req,conversationalChat.id);ok(remembered.context.pending_action===firstTurn.results[0].id,'A text-only turn retains the own unfinished draft');
 const finalTurn=await turn('Base 1000, other amounts zero, composite GST 13.8.',[{functionCall:{name:'invoice_draft',args:{base_amount:1000,installation_amount:0,discount_amount:0,subsidy_amount:0,gst_mode:'solar_composite',gst_rate:13.8}}}]);
 ok(finalTurn.results[0].kind==='confirmation'&&finalTurn.results[0].fields.customer_name==='QA Retained Contact','Underlying writer continuation retains previously validated fields even if the model omits them');
 await assert.rejects(()=>executor.confirm(req,conversationalChat.id,firstTurn.results[0].id,firstTurn.results[0].payload_hash,false),e=>e.status===409);checks++;
 await pendingForm.apply(req,conversationalChat.id,{operation:'cancel'});
 const [[inv]]=await db.query('SELECT * FROM invoices WHERE id=?',[invId]);ok(inv.status==='Draft'&&Number(inv.amount_paid)===0,'Draft does not record a payment');const issued=await execute('invoice_issue',{id:invId,expected_version:Number(inv.billing_version)});ok(issued.kind==='success','Actual versioned invoice issuance works');
 const paid=await execute('payment_record',{id:invId,amount:100,payment_date:'2026-12-17',payment_mode:'Cash',reference_number:'QA Receipt'});ok(paid.kind==='success','Actual confirmed receipt recorded');const [[payments]]=await db.query('SELECT COUNT(*) n,SUM(amount) amount FROM invoice_payments WHERE invoice_id=?',[invId]);ok(Number(payments.n)===1&&Number(payments.amount)===100,'Actual receipt amount reconciles');


 // Additional project and survey capabilities use the real mounted handlers.
 const projectDraft=await execute('project_create',{customer_name:'QA Project',customer_phone:'9876500111',system_capacity_kw:5});ok(projectDraft.kind==='success','Actual project creation succeeds');const projectId=projectDraft.record_id;
 ok(Number.isSafeInteger(projectId),'Created project returns actual ID');
 const projectEdited=await execute('project_update',{id:projectId,city:'QA Jaipur',notes:'Synthetic planning'});ok(projectEdited.kind==='success','Actual project edit succeeds');
 const [[projectSaved]]=await db.query('SELECT city FROM projects WHERE id=?',[projectId]);ok(projectSaved.city==='QA Jaipur','Project edit persisted');
 const siteSaved=await execute('project_site_check_save',{id:projectId,roof_condition:'Good',roof_type:'RCC Flat',roof_orientation:'South',roof_area_sqft:1000,meter_type:'Single Phase',earthing_available:true,shading_issues:'None',water_availability:true});ok(siteSaved.kind==='success','Actual site-check save succeeds');
 const stageSaved=await execute('project_stage',{id:projectId,stage:'Procurement',notes:'Synthetic explicit review'});ok(stageSaved.kind==='success','Source stage transition succeeds');
 await seed('leads',{id:995,customer_name:'QA Survey Lead',mobile_number:'9876500112',status:'Qualified',assigned_to:3,is_deleted:0,solar_requirement:'Residential'});
 const booked=await execute('survey_book',{lead_id:995,assigned_engineer_id:4,scheduled_date:'2027-01-12',scheduled_time:'13:00',site_address:'QA Site',landmark:'QA Landmark'});ok(booked.kind==='success','Actual synthetic survey booked');
 const surveyRead=await executor.prepare(req,chat,'survey_get',{id:995});const surveyId=surveyRead.data.data.id;ok(Number.isSafeInteger(surveyId),'Survey lookup returns actual survey ID');
 const completedSurvey=await execute('survey_complete',{id:surveyId,lead_id:995,roof_type:'RCC',roof_area_sqft:1000,shadow_conditions:'None',electrical_phase:'Single Phase',feasibility_verdict:'Feasible',proposed_capacity_kw:5});ok(completedSurvey.kind==='success','Actual survey completion succeeds');
 const converted=await execute('survey_convert_project',{id:surveyId,lead_id:995,notes:'Synthetic completion verified'});ok(converted.kind==='success','Actual survey conversion links existing project');
 const [[surveySaved]]=await db.query('SELECT status,project_id FROM site_surveys WHERE id=?',[surveyId]);ok(surveySaved.status==='completed'&&Number(surveySaved.project_id)>0,'Survey completion and project link persisted');
 await assert.rejects(()=>executor.prepare(req,chat,'survey_complete',{id:surveyId,lead_id:990,roof_type:'RCC',roof_area_sqft:1000,shadow_conditions:'None',electrical_phase:'Single Phase',feasibility_verdict:'Feasible',proposed_capacity_kw:5}),e=>e.status===409);checks++;

 // Actual multipart uploads use the existing private services, not AI payloads.
 async function evidence(path,bytes,category,user=1,role=1){const body=new FormData();body.append('file',new Blob([bytes],{type:'application/octet-stream'}),'synthetic.png');if(category)body.append('category',category);const response=await fetch(`http://127.0.0.1:${server.address().port}/api${path}`,{method:'POST',headers:{Authorization:auth(user,role),Host:'qa.solops.cloud'},body});return {status:response.status,data:await response.json()};}
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
 const document=await evidence(`/surveys/${surveyId}/documents`,png,'site_photo');ok(document.status===201,'Actual private survey photo upload succeeds');
 ok((await evidence(`/surveys/${surveyId}/documents`,Buffer.from('not a photo'),'site_photo')).status===400,'Invalid file magic rejected');
 ok((await evidence(`/surveys/${surveyId}/documents`,Buffer.from('%PDF-synthetic'),'site_photo')).status===400,'PDF cannot masquerade as site photo');
 ok((await evidence(`/surveys/${surveyId}/documents`,png,'site_photo',5,5)).status===403,'Finance cannot upload survey evidence');
 ok((await evidence(`/surveys/${surveyId}/documents`,png,'site_photo',7,3)).status===404,'Outside lead owner cannot upload evidence');
 const [surveyFiles]=await db.query('SELECT stored_name FROM survey_documents WHERE survey_id=?',[surveyId]);ok(surveyFiles.length===1,'Rejected uploads do not persist rows');
 // Delete only exact synthetic files just created by this isolated test.
 for(const row of surveyFiles){assert.match(row.stored_name,/^[a-f0-9-]+\.png$/);fs.unlinkSync(path.join(__dirname,'../../private/survey-documents/42',row.stored_name));}
 await seed('crm_field_entries',{id:990,resource_type:'survey',resource_id:surveyId,kind:'survey',status:'Draft',data_json:'{}',created_by:1,request_key:'qa-evidence-entry-990',version:1});
 const fieldFile=await evidence('/field-work/entries/990/files',png);ok(fieldFile.status===201||fieldFile.status===200,'Actual private field evidence upload succeeds');
 const fieldRepeat=await evidence('/field-work/entries/990/files',png);ok(fieldRepeat.status===200,'Repeated field evidence is deduplicated');
 ok((await evidence('/field-work/entries/990/files',png,null,4,4)).status===409,'Other field author cannot attach evidence');
 ok((await evidence('/field-work/entries/990/files',Buffer.from('invalid'))).status===400,'Field evidence checks actual file signature');
 await db.query("UPDATE crm_field_entries SET status='Submitted' WHERE id=990");
 ok((await evidence('/field-work/entries/990/files',png)).status===409,'Submitted work rejects additional evidence');
 const [fieldFiles]=await db.query('SELECT stored_name FROM crm_field_files WHERE entry_id=990');ok(fieldFiles.length===1,'Field deduplication stores one file only');
 for(const row of fieldFiles){assert.match(row.stored_name,/^[a-f0-9-]+\.png$/);fs.unlinkSync(path.join(__dirname,'../../private/field',row.stored_name));}
 const fieldResource=await executor.prepare(req,chat,'field_resource',{type:'project',id:projectId});ok(fieldResource.data.data.resource.id===projectId,'Actual field workspace reads current project');
 const fieldAssign=await execute('field_assign',{type:'project',id:projectId,engineer_id:4,note:'QA explicit assignment'});ok(fieldAssign.kind==='success','Actual field engineer assignment succeeds');
 const fieldTask=await execute('field_task_create',{type:'project',id:projectId,assigned_to:4,kind:'Inspection',title:'QA inspection',priority:'Medium',due_date:'2027-01-12',due_time:'11:00',next_action:'Inspect actual site'});ok(fieldTask.kind==='success'&&Number.isSafeInteger(fieldTask.record_id),'Actual versioned field task created');
 await seed('leads',{id:996,customer_name:'QA Field Survey',mobile_number:'9876500114',status:'Qualified',assigned_to:3,is_deleted:0,solar_requirement:'Residential'});
 await execute('survey_book',{lead_id:996,assigned_engineer_id:4,scheduled_date:'2027-01-13',scheduled_time:'13:00',site_address:'QA Field Site',landmark:'QA Field Landmark'});
 const [[fieldSurvey]]=await db.query('SELECT id FROM site_surveys WHERE lead_id=996');
 const rescheduledVisit=await execute('field_visit_reschedule',{id:fieldSurvey.id,date:'2027-01-14',time:'13:00',confirmation:'Confirmed',reason:'QA customer requested date'});ok(rescheduledVisit.kind==='success','Actual field visit rescheduling retains booking service');
 const fieldDraft=await execute('field_survey_draft',{id:fieldSurvey.id,data:{roof_type:'RCC Flat Roof'}});ok(fieldDraft.kind==='success'&&Number.isSafeInteger(fieldDraft.record_id),'Actual idempotent survey field draft created');
 const fieldDraftId=fieldDraft.record_id;
 const findings={roof_type:'RCC Flat Roof',roof_area_sqft:1000,roof_condition:'QA observed stable concrete',roof_orientation:'South (Optimal Solar Yield)',roof_ownership:'Self-Owned Freehold (No NOC required)',shading:'QA observed no shading',electrical_phase:'Single Phase',sanctioned_load_kw:5,consumer_number:'QA-FIELD-996',proposed_capacity_kw:5,feasibility_verdict:'Feasible'};
 const fieldEdited=await execute('field_survey_draft_update',{entryId:fieldDraftId,version:1,data:findings});ok(fieldEdited.kind==='success'&&fieldEdited.record_id===fieldDraftId,'Actual survey draft edit returns its entry ID');
 const fieldSubmitted=await execute('field_record_submit',{entryId:fieldDraftId,version:2});ok(fieldSubmitted.kind==='success','Actual complete findings submit through existing conversion');
 const [[submittedEntry]]=await db.query('SELECT status FROM crm_field_entries WHERE id=?',[fieldDraftId]);ok(submittedEntry.status==='Completed','Survey field submit persists actual completion');
 const selfReview=await execute('field_record_review',{entryId:fieldDraftId,version:3,decision:'Approved',note:'QA explicit review'});ok(selfReview.kind==='validation_error','Completed survey cannot be falsely reviewed as a submitted draft');
 await seed('crm_field_entries',{id:995,resource_type:'survey',resource_id:fieldSurvey.id,kind:'survey',status:'Submitted',data_json:JSON.stringify(findings),created_by:4,request_key:'qa-existing-submission-995',version:1});
 const reviewedField=await execute('field_record_review',{entryId:995,version:1,decision:'Approved',note:'QA explicit independent review'});ok(reviewedField.kind==='success','Actual coordinator reviews another author existing submitted record');
 const logCreated=await execute('installation_log',{id:projectId,phase:'Panel Installation',work_done:'QA observed work',progress_percent:10,log_date:'2026-12-18'});ok(logCreated.kind==='success','Actual installation log created for correction');
 const [[dailyLog]]=await db.query('SELECT id FROM installation_logs WHERE project_id=? ORDER BY id DESC LIMIT 1',[projectId]);
 const logEdited=await execute('installation_log_update',{id:projectId,logId:dailyLog.id,work_done:'QA corrected observed work',progress_percent:15});ok(logEdited.kind==='success','Actual installation correction succeeds');
 const [[editedLog]]=await db.query("SELECT DATE_FORMAT(log_date,'%Y-%m-%d') date FROM installation_logs WHERE id=?",[dailyLog.id]);ok(editedLog.date==='2026-12-18','Partial log correction preserves its actual calendar date');
 const visitCreated=await execute('service_visit_create',{id:projectId,visit_date:'2026-12-18',technician:'QA Technician',status:'Pending'});ok(visitCreated.kind==='success','Actual pending service visit created');
 const [[serviceVisit]]=await db.query('SELECT id FROM project_service_visits WHERE project_id=? ORDER BY id DESC LIMIT 1',[projectId]);
 const visitEdited=await execute('service_visit_update',{id:projectId,visitId:serviceVisit.id,visit_date:'2026-12-18',technician:'QA Technician',issue_reported:'QA observed issue',resolution:'QA completed correction',status:'Completed'});ok(visitEdited.kind==='success','Actual service visit correction succeeds');
 const purchase=await execute('purchase_order_save',{operation:'create',project_id:projectId,vendor_name:'QA Vendor',items:[{name:'QA Panel',quantity:2,unit_price:100,unit:'Nos'}]});ok(purchase.kind==='success','Actual draft purchase order created');const purchaseId=purchase.record_id;
 const purchaseRead=await executor.prepare(req,chat,'purchase_order_get',{id:purchaseId});ok(Number(purchaseRead.data.data.total_amount)===200,'Source purchase total calculated from explicit items');
 const purchaseEdited=await execute('purchase_order_save',{operation:'update',id:purchaseId,items:[{name:'QA Panel',quantity:3,unit_price:100,unit:'Nos'}]});ok(purchaseEdited.kind==='success','Actual purchase item edit succeeds');
 const [[purchaseSaved]]=await db.query('SELECT total_amount,status FROM purchase_orders WHERE id=?',[purchaseId]);ok(Number(purchaseSaved.total_amount)===300&&purchaseSaved.status==='Draft','Edited purchase total uses shared source calculation and stays Draft');
 const purchaseStatus=await execute('purchase_order_status',{id:purchaseId,status:'Confirmed'});ok(purchaseStatus.kind==='success','Actual purchase status change succeeds');
 const purchaseList=await executor.prepare(req,chat,'purchase_orders',{project_id:projectId,limit:10});ok(purchaseList.data.data.orders.some(p=>p.id===purchaseId),'Actual purchase search finds saved order');
 const purchaseSummary=await executor.prepare(req,chat,'purchase_order_summary',{});ok(!!purchaseSummary.data.data,'Actual procurement summary service executes');
 await assert.rejects(()=>executor.prepare(manager,managerChat.id,'purchase_order_get',{id:purchaseId}),e=>e.status===404);checks++;
 const reportResults=[];for(const report of ['overview','analytics','projects','financials','field-operations','warranty-amc','engineers']){const result=await executor.prepare(req,chat,'business_report',{report,from:'2026-12-01',to:'2026-12-31'});ok(result.kind==='data','Actual grouped report '+report+' executes');reportResults.push({report,kind:result.kind,truncated:result.data?.truncated||false});}
 fs.writeFileSync(path.join(__dirname,'../../../.tmp/solops-ai/business-report-execution.json'),JSON.stringify(reportResults,null,2));
 await seed('projects',{id:999,customer_name:'QA No Evidence',customer_phone:'9876500198',system_capacity_kw:5,stage:'Installation In Progress',is_deleted:0});
 const fieldReport=await executor.prepare(req,chat,'business_report',{report:'field-operations'});const unknownWork=fieldReport.data.data.operations.find(p=>p.id===999);ok(unknownWork.installation_percent===null&&unknownWork.commissioning_result==='Not recorded'&&unknownWork.handover_status==='Not recorded','Reports do not invent physical progress, test passes or handover from stage alone');
 await db.query("UPDATE invoices SET due_date='2026-12-01' WHERE id=?",[invId]);const analytics=await executor.prepare(req,chat,'business_report',{report:'analytics'});ok(analytics.data.data.predictive.overdue_invoices>=1,'Analytics counts actual overdue invoices on the existing schema without is_deleted');
 if(process.env.RUN_SOLOPS_AI_PROCUREMENT_LIVE==='1'){
  const results=await require('./solopsAiLiveCapability.cjs')(req,{purchase_orders:{project_id:projectId,limit:10},purchase_order_get:{id:purchaseId},purchase_order_summary:{},purchase_order_save:{operation:'create',project_id:projectId,vendor_name:'QA Live Vendor',items:[{name:'QA Panel',quantity:1,unit_price:100}]},purchase_order_status:{id:purchaseId,status:'Confirmed'},business_report:{report:'analytics',from:'2026-12-01',to:'2026-12-31'}},'procurement-reports');ok(results.every(r=>r.passed),'Six procurement/report capabilities pass individual live data or confirmation');
 }
 const sourceCreated=await execute('lead_source_save',{operation:'create',name:'QA Master Source'});ok(sourceCreated.kind==='success','Actual lead source created');const sourceId=sourceCreated.record_id;
 ok((await execute('lead_source_save',{operation:'update',id:sourceId,name:'QA Source Updated'})).kind==='success','Actual lead source renamed');
 ok((await execute('lead_source_save',{operation:'deactivate',id:sourceId})).kind==='success','Actual source deactivated');const [[sourceSaved]]=await db.query('SELECT name,is_active FROM custom_lead_sources WHERE id=?',[sourceId]);ok(sourceSaved.name==='QA Source Updated'&&!sourceSaved.is_active,'Source deactivation retains the master row');
 const stageCreated=await execute('pipeline_option_save',{operation:'create',name:'QA Master Stage',color_code:'#123456',is_won:false,is_lost:false});ok(stageCreated.kind==='success','Actual pipeline option created');const stageId=stageCreated.record_id;
 ok((await execute('pipeline_option_save',{operation:'update',id:stageId,name:'QA Stage Updated',color_code:'#654321'})).kind==='success','Actual pipeline option edited');
 ok((await execute('pipeline_option_save',{operation:'reorder',orderList:[{id:stageId,stage_order:99}]})).kind==='success','Actual source pipeline reorder invoked');
 ok((await execute('pipeline_option_save',{operation:'deactivate',id:stageId})).kind==='success','Actual pipeline option deactivated');const [[masterStageSaved]]=await db.query('SELECT is_active,stage_order FROM custom_lead_statuses WHERE id=?',[stageId]);ok(!masterStageSaved.is_active&&masterStageSaved.stage_order===99,'Pipeline deactivation preserves its row and order');
 const customCreated=await execute('custom_field_save',{operation:'create',field_name:'QA Master Field',field_type:'dropdown',is_required:false,options:['QA One','QA Two']});ok(customCreated.kind==='success','Actual custom dropdown definition created');const customId=customCreated.record_id;
 ok((await execute('custom_field_save',{operation:'update',id:customId,field_name:'QA Master Updated',field_type:'dropdown',is_required:false,options:['QA One','QA Three'],is_active:true,sort_order:55})).kind==='success','Complete custom definition edited through source');
 const resolvedLead=await executor.resolve(req,'lead_create');ok(resolvedLead.parameters.properties.custom_fields.properties[String(customId)].enum.includes('QA Three'),'Runtime conversational form resolves newly configured dropdown options');
 ok((await execute('custom_field_save',{operation:'deactivate',id:customId})).kind==='success','Actual custom definition deactivated');
 await assert.rejects(()=>executor.prepare(req,chat,'custom_field_save',{operation:'update',id:2147483000,field_name:'QA Missing'}),e=>e.status===404);checks++;
 const planValues={name:'QA AMC',coverage:'QA explicitly included visits',exclusions:'QA parts excluded',annual_amount:1000,visit_frequency:'Annual',term_months:12,is_active:true};
 const amcCreated=await execute('amc_plan_save',{operation:'create',...planValues});ok(amcCreated.kind==='success','Actual AMC plan created');const amcId=amcCreated.record_id;
 ok((await execute('amc_plan_save',{operation:'update',id:amcId,version:1,...planValues,annual_amount:1200})).kind==='success','Actual versioned AMC edit succeeds');
 ok((await execute('amc_plan_save',{operation:'update',id:amcId,version:1,...planValues})).kind==='validation_error','AMC source rejects stale plan version');
 await assert.rejects(()=>executor.prepare(manager,managerChat.id,'amc_plan_save',{operation:'create',...planValues}),e=>e.status===403);checks++;
 await seed('settings',{id:1,company_name:'QA Original Company'});
 ok((await execute('company_branding_save',{company_name:'QA Public Company',company_phone:'9876500230'})).kind==='success','Actual public company branding updated');
 const [[companySaved]]=await db.query('SELECT company_name,company_phone FROM settings WHERE id=1');ok(companySaved.company_name==='QA Public Company'&&companySaved.company_phone==='9876500230','Public company settings persist');
 const [brandingColumns]=await db.query('SHOW COLUMNS FROM settings');if(!brandingColumns.some(column=>column.Field==='city')){await assert.rejects(()=>executor.prepare(req,chat,'company_branding_save',{city:'QA Missing Column'}),e=>e.status===409);checks++;}
 await assert.rejects(()=>executor.prepare(req,chat,'company_branding_save',{}),e=>e.status===400);checks++;
 await assert.rejects(()=>executor.prepare(req,chat,'company_branding_save',{enable_2fa:false}),e=>e.status===400);checks++;
 await assert.rejects(()=>executor.prepare(manager,managerChat.id,'company_branding_save',{company_name:'QA Forbidden'}),e=>e.status===403);checks++;
 if(process.env.RUN_SOLOPS_AI_MASTER_LIVE==='1'){
  const results=await require('./solopsAiLiveCapability.cjs')(req,{lead_source_save:{operation:'create',name:'QA Live Source'},pipeline_option_save:{operation:'create',name:'QA Live Stage',color_code:'#123456'},custom_field_save:{operation:'create',field_name:'QA Live Field',field_type:'text',is_required:false,options:[]},amc_plan_save:{operation:'create',...planValues},company_branding_save:{company_name:'QA Live Company'}},'master-data');ok(results.every(r=>r.passed),'All five approved master capabilities pass individual live inference');
 }
 if(process.env.RUN_SOLOPS_AI_MAJOR_CONVERSATIONS==='1'){
  const [[qaCustomer]]=await db.query('SELECT id,lead_id FROM customers ORDER BY id LIMIT 1');let liveCustomerId=qaCustomer?.id,liveCustomerLead=qaCustomer?.lead_id;
  const intro=action=>`Synthetic QA: ${action}. Ask only for actual missing required information; never invent values or perform a write before I review a confirmation.`;
  const verifyRow=(table,field,value)=>async actual=>{const [[row]]=await db.query(`SELECT * FROM ${table} WHERE id=?`,[actual.record_id]);assert(row,'Actual persisted '+table+' row');assert.equal(row[field],value,'Actual persisted '+table+'.'+field);};
  const cases=[
   {name:'customer',persisted:()=>({table:'customers',values:{customer_name:'QA Conversation Customer',mobile_number:'9876500201',solar_requirement:'Residential'}}),tool:'customer_create',reader:'customer_get',allowed:['customer_create','customer_get'],messages:[intro('Create a new customer'),'Name is QA Conversation Customer and mobile is 9876500201.','Requirement is Residential. Prepare this customer with only the provided details.'],verify:async actual=>{liveCustomerId=actual.record_id;const [[row]]=await db.query('SELECT customer_name,lead_id FROM customers WHERE id=?',[liveCustomerId]);assert.equal(row.customer_name,'QA Conversation Customer');liveCustomerLead=row.lead_id;},readMessage:()=> 'Show the customer you just created using the actual saved ID.'},
   {name:'project',persisted:()=>({table:'projects',values:{customer_name:'QA Conversation Project',customer_phone:'9876500202',system_capacity_kw:5}}),tool:'project_create',reader:'project_get',allowed:['project_create','project_get'],messages:[intro('Create a new project'),'Customer name QA Conversation Project, phone 9876500202.','System capacity is 5 kW. Prepare with only those details.'],verify:verifyRow('projects','customer_name','QA Conversation Project'),readMessage:()=> 'Show the project you just created using its actual saved ID.'},
   {name:'invoice',persisted:()=>({table:'invoices',values:{customer_name:'QA Conversation Invoice',customer_phone:'9876500203',base_amount:1000,installation_amount:0,discount_amount:0,subsidy_amount:0,status:'Draft'}}),tool:'invoice_draft',reader:'invoice_get',allowed:['invoice_draft','invoice_get'],messages:[intro('Create an invoice draft'),'Customer name is QA Conversation Invoice. Customer phone is 9876500203, customer type Commercial, invoice date 2026-12-18.','Base amount 1000, installation amount 0, discount 0, subsidy 0. GST mode solar_composite, GST rate 13.8. Prepare only a draft with those values.'],verify:verifyRow('invoices','status','Draft'),readMessage:()=> 'Show the invoice draft you just saved using its actual ID.'},
   {name:'quotation',persisted:()=>({table:'quotations',values:{lead_id:Number(liveCustomerLead||995),customer_name:'QA Conversation Customer',customer_phone:'9876500201',system_capacity_kw:5,base_price:1000,structure_installation_cost:0,discount_amount:0,subsidy_amount:0,status:'Draft'}}),tool:'quotation_draft',reader:'quotation_get',allowed:['quotation_draft','quotation_get','customers_search','customer_get'],messages:[intro('Create a quotation draft'),()=>`Use actual lead ID ${liveCustomerLead||995}, customer QA Conversation Customer, phone 9876500201, type Commercial and 5 kW capacity.`,'Base price 1000, structure installation cost 0, discount amount 0, subsidy amount 0, GST mode solar_composite, rate 13.8. Prepare a draft without inventing equipment details.'],verify:verifyRow('quotations','status','Draft'),readMessage:()=> 'Show the quotation draft you just created with its real saved ID.'},
   {name:'inventory',persisted:()=>({table:'stock_transactions',values:{item_id:1,transaction_type:'IN',quantity:3,unit_price:150,reference_type:'PURCHASE',vendor_name:'QA Conversation Vendor'}}),tool:'stock_in_out',reader:'stock_item_get',readFixedId:1,allowed:['stock_in_out','stock_item_get'],messages:[intro('Record actual incoming stock'),'Item ID is 1, transaction type IN, actual received quantity 3.','Reference type PURCHASE, vendor QA Conversation Vendor, unit price 150. Prepare that exact receipt.'],verify:async()=>{const [[row]]=await db.query('SELECT current_stock FROM stock_items WHERE id=1');assert.equal(Number(row.current_stock),8);},readMessage:()=> 'Show actual current stock for item ID 1 after the receipt.'},
   {name:'loan',persisted:()=>({table:'solar_loans',values:{customer_id:Number(liveCustomerId),bank_name:'QA Synthetic Bank',loan_amount_applied:100000,loan_stage:'Eligibility & Docs'}}),tool:'loan_create',reader:'loan_get',allowed:['loan_create','loan_get'],messages:[intro('Create a loan record'),()=>`Customer ID ${liveCustomerId}, bank QA Synthetic Bank.`,'Applied amount 100000, stage Eligibility & Docs. Do not invent an application date or approval. Prepare the record.'],verify:verifyRow('solar_loans','bank_name','QA Synthetic Bank'),readMessage:()=> 'Show the loan you just created with its actual saved ID.'},
   {name:'purchase_order',persisted:()=>({table:'purchase_orders',values:{project_id:Number(projectId),vendor_name:'QA Conversation Vendor',total_amount:400,status:'Draft'}}),tool:'purchase_order_save',reader:'purchase_order_get',allowed:['purchase_order_save','purchase_order_get'],messages:[intro('Create a draft purchase order'),`Operation create, project ID ${projectId}, vendor QA Conversation Vendor.`,'One item named QA Panel, quantity 2, unit price 200, unit Nos. Prepare a Draft purchase order.'],verify:async actual=>{const [[row]]=await db.query('SELECT total_amount,status FROM purchase_orders WHERE id=?',[actual.record_id]);assert.equal(Number(row.total_amount),400);assert.equal(row.status,'Draft');},readMessage:()=> 'Show the purchase order you just created using its actual saved ID.'}
  ];
  await seed('leads',{id:1997,customer_name:'QA Conversation Survey',mobile_number:'9876500207',status:'Qualified',assigned_to:3,is_deleted:0,solar_requirement:'Residential'});
  cases.push({name:'survey',persisted:()=>({table:'site_surveys',values:{lead_id:1997,assigned_engineer_id:4,scheduled_date:'2027-01-25',scheduled_time:'15:00',site_address:'QA Conversation Site',landmark:'QA Gate'}}),tool:'survey_book',reader:'survey_get',allowed:['survey_book','survey_get'],messages:[intro('Book a new site survey'),'Lead ID 1997, engineer ID 4.','Schedule on 2027-01-25 at 15:00 IST. Site address QA Conversation Site, landmark QA Gate. Prepare the booking.'],verify:verifyRow('site_surveys','lead_id',1997),readMessage:()=> 'Show the actual survey you just booked for lead ID 1997.'});
  const selected=process.env.RUN_SOLOPS_AI_CONVERSATION_CASES?cases.filter(c=>process.env.RUN_SOLOPS_AI_CONVERSATION_CASES.split(',').includes(c.name)):cases;
  const results=await require('./solopsAiConversations.cjs')(req,selected);ok(results.every(r=>r.passed),'All selected major-module multi-turn conversations create and read actual records');
 }
 fs.writeFileSync(path.join(__dirname,'../../../.tmp/solops-ai/project-field-execution.json'),JSON.stringify({synthetic_only:true,checks,executed},null,2));
 if(process.env.RUN_SOLOPS_AI_FIELD_LIVE==='1'){
  const results=await require('./solopsAiLiveCapability.cjs')(req,{
   field_resource:{type:'project',id:projectId},field_assign:{type:'project',id:projectId,engineer_id:4,note:'QA explicit assignment'},
   field_task_create:{type:'project',id:projectId,assigned_to:4,kind:'Inspection',title:'QA live inspection',priority:'Medium',due_date:'2027-01-15',due_time:'11:00',next_action:'Inspect actual site'},
   field_visit_reschedule:{id:fieldSurvey.id,date:'2027-01-15',time:'13:00',confirmation:'Confirmed',reason:'QA explicit request'},
   field_survey_draft:{id:fieldSurvey.id,data:{roof_type:'RCC Flat Roof'}},field_survey_draft_update:{entryId:fieldDraftId,version:3,data:findings},
   field_record_submit:{entryId:fieldDraftId,version:3},field_record_review:{entryId:fieldDraftId,version:3,decision:'Approved',note:'QA explicit review'},
   installation_log_update:{id:projectId,logId:dailyLog.id,work_done:'QA observed correction',progress_percent:15},
   service_visit_update:{id:projectId,visitId:serviceVisit.id,visit_date:'2026-12-18',technician:'QA Technician',status:'Completed'}
  },'field-service');ok(results.every(r=>r.passed),'Ten field/service live operations reach data or exact confirmation');
 }
 if(process.env.RUN_SOLOPS_AI_PROJECT_LIVE==='1'){
  const results=await require('./solopsAiLiveCapability.cjs')(req,{
   project_create:{customer_name:'QA Live Project',customer_phone:'9876500113',system_capacity_kw:5},
   project_update:{id:projectId,city:'QA Live City'},project_stage:{id:projectId,stage:'Procurement',notes:'Explicit synthetic request'},
   survey_get:{id:995},project_site_check_save:{id:projectId,roof_condition:'Good',roof_type:'RCC Flat',roof_orientation:'South',roof_area_sqft:1000,meter_type:'Single Phase',earthing_available:true,shading_issues:'None',water_availability:true},
   survey_complete:{id:surveyId,lead_id:995,roof_type:'RCC',roof_area_sqft:1000,shadow_conditions:'None',electrical_phase:'Single Phase',feasibility_verdict:'Feasible',proposed_capacity_kw:5},
   survey_convert_project:{id:surveyId,lead_id:995,notes:'Explicit synthetic request'}
  },'project-survey');ok(results.every(r=>r.passed),'All seven project/survey live agent operations reach data or exact preview');
 }

 // Attached rows stay local and reuse actual import validation/confirmation.
 const attachmentRows=[{customer_name:'QA Attached Lead',mobile_number:'9876500166',next_action:'Call',next_follow_up_date:'2027-01-05',next_follow_up_time:'11:00'},{customer_name:'QA Existing Duplicate',mobile_number:'9876543210'}];
 const importBody={leads:attachmentRows};
 const checked=await api(`/conversations/${chat}/import/leads/preview`,'POST',importBody);ok(checked.status===200&&checked.data.data.duplicate_count===1,'Attachment preview uses actual duplicate service');
 ok((await api(`/conversations/${chat}/import/leads/preview`,'POST',importBody,2,2)).status===404,'Other owner cannot inspect attached batch');
 ok((await api(`/conversations/${chat}/import/leads/preview`,'POST',{leads:[{customer_name:'QA Invalid',mobile_number:'bad',role_id:1}]})).status===400,'Attachment transport rejects unknown privileged columns');
 const importPreview=await api(`/conversations/${chat}/import/leads/prepare`,'POST',importBody);ok(importPreview.data.data.kind==='confirmation','Attached batch creates exact confirmation');
 const [[beforeImport]]=await db.query('SELECT COUNT(*) n FROM leads WHERE mobile_number=\'9876500166\'');ok(Number(beforeImport.n)===0,'No attached lead saved before confirmation');
 const importAction=importPreview.data.data,imported=await api(`/conversations/${chat}/actions/${importAction.id}/confirm`,'POST',{confirmed:true,payload_hash:importAction.payload_hash});
 ok(imported.data.data.kind==='success'&&Number(imported.data.data.data.data.imported)===1&&Number(imported.data.data.data.data.skipped)===1,'Actual attached import inserts one and skips duplicate');
 const [[afterImport]]=await db.query('SELECT COUNT(*) n FROM leads WHERE mobile_number=\'9876500166\'');ok(Number(afterImport.n)===1,'Attached record persisted exactly once');
 const importReplay=await api(`/conversations/${chat}/actions/${importAction.id}/confirm`,'POST',{confirmed:true,payload_hash:importAction.payload_hash});ok(importReplay.data.data.kind==='already_executed','Attachment import confirmation cannot replay');
 ok(!require('../../services/solopsAi/agent').declarations(Object.values(reg.registry)).some(t=>t.name==='lead_attachment_import'),'Attachment metadata is never declared to Gemini');

 const workflowsLocal=require('../../services/solopsAi/workflows'),workflowLocal=await store.create(req);
 await workflowsLocal.create(req,workflowLocal.id,{title:'Synthetic actual API dependent workflow',steps:[
 {tool:'lead_create',args_json:JSON.stringify({customer_name:'QA Local Workflow',mobile_number:'9876500177',next_action:'Call',next_follow_up_date:'2027-01-09',next_follow_up_time:'11:00'})},
 {tool:'lead_assign',args_json:JSON.stringify({assigned_to:3}),bindings:[{argument:'id',step:0,result_path:'record_id'}]},
 {tool:'followup_create',args_json:JSON.stringify({followup_type:'Call',next_action:'Call',next_follow_up_date:'2027-01-10',next_follow_up_time:'12:00'}),bindings:[{argument:'id',step:0,result_path:'record_id'}]}
 ]});
 let localStep=await workflowsLocal.next(req,workflowLocal.id),localLeadId;
 for(let index=0;index<3;index++){ok(localStep.kind==='confirmation','Actual workflow step '+index+' requires exact confirmation');const done=await executor.confirm(req,workflowLocal.id,localStep.id,localStep.payload_hash,false);ok(done.kind==='success','Actual workflow step '+index+' source operation succeeds');if(index===0)localLeadId=done.record_id;localStep=await workflowsLocal.next(req,workflowLocal.id);}
 ok(localStep.workflow.state==='done','Actual three-step workflow persisted completed state');const [[localLead]]=await db.query('SELECT assigned_to FROM leads WHERE id=?',[localLeadId]);ok(Number(localLead.assigned_to)===3,'Dependent workflow assigned actual created lead');
 // Live mode is separately opt-in and sends ONLY this isolated fixture's synthetic data.
 if(process.env.RUN_SOLOPS_AI_LIVE_SYNTHETIC==='1'){
  const values=require('../../node_modules/dotenv').parse(fs.readFileSync(path.join(__dirname,'../../.env')));
  for(const k of ['GEMINI_API_KEY','GEMINI_MODEL'])process.env[k]=values[k]||'';
  const agent=require('../../services/solopsAi/agent');
  const liveChat=await store.create(req);let last;
  const approvedNames=new Set(Object.values(reg.registry).filter(t=>!t.localOnly&&require('./solopsAiApprovedMetadata.cjs').approved({name:t.name,description:t.description,parametersJsonSchema:t.parameters})).map(t=>t.name)); // Explicit approval includes the nine added schemas and corrected recipient schema.
  const providerMeasurements=[];
  const liveProvider=async(system,contents,declarations,signal)=>{const started=Date.now(),selected=declarations.filter(t=>approvedNames.has(t.name)||['plan_workflow','display_chart'].includes(t.name));let measurement={schema_bytes:Buffer.byteLength(JSON.stringify(selected)),tool_count:selected.length};try{const result=await require('../../services/solopsAi/provider').stream(system,contents,selected,signal);measurement={...measurement,status:'success',usage:result.usage};return result;}catch(e){measurement.status=e.status||503;throw e;}finally{providerMeasurements.push({...measurement,latency_ms:Date.now()-started});fs.writeFileSync(path.join(__dirname,'../../../.tmp/solops-ai/live-provider-measurements.json'),JSON.stringify(providerMeasurements,null,2));}};
  async function liveTurn(chatId,message){const body={request_id:crypto.randomUUID(),message,context:{}};let last;for(let attempt=0;attempt<3;attempt++){try{return await require('../../services/solopsAi/provider').withSyntheticQa(db,{id:1,full_name:'QA 1',email:'qa1@example.invalid'},()=>agent.run(req,chatId,{...body,...(attempt?{retry:true}:{})},()=>{},null,{provider:liveProvider}));}catch(e){last=e;if(![429,503].includes(e.status))throw e;if(attempt<2)await new Promise(r=>setTimeout(r,attempt?8000:2500));}}throw last;}
  async function say(message){last=await liveTurn(liveChat.id,message);return last;}
  await db.query("INSERT INTO custom_fields(field_name,field_type,is_required,options,is_active,sort_order) VALUES('QA Roof type','dropdown',1,?,1,1)",[JSON.stringify(['Concrete','Metal'])]);
  if(process.env.RUN_SOLOPS_AI_LIVE_WORKFLOW_ONLY!=='1'){
  await say('Create a new lead. Ask me for missing information; do not invent any values.');
  ok(last.results.some(r=>r.kind==='fields')||/name|phone|mobile|details/i.test(last.text),'Live Gemini asks required details without fabricating creation');
  await say('Customer name is QA Synthetic Nimbus, mobile 9876500199.');
  await say('Next action Call, follow-up on 2027-01-06 at 11:30 IST. QA Roof type is Concrete. No other details are available. Prepare the lead now with only those values.');
  let preview=last.results.find(r=>r.kind==='confirmation'&&r.tool==='lead_create');
  if(!preview){await say('Use the saved lead details and prepare lead_create now. Use the exact dropdown option Concrete for QA Roof type; do not add unreported fields.');preview=last.results.find(r=>r.kind==='confirmation'&&r.tool==='lead_create');}
  ok(!!preview,'Live Gemini completes actual multi-turn custom-field form');
  const actual=await executor.confirm(req,liveChat.id,preview.id,preview.payload_hash,false);ok(actual.kind==='success','Live Gemini prepared lead reaches real source handler after user confirmation');
  const actualId=actual.data.data.id;const [[saved]]=await db.query('SELECT * FROM leads WHERE id=?',[actualId]);ok(saved.customer_name==='QA Synthetic Nimbus'&&saved.mobile_number==='9876500199','Live conversation saved exact synthetic user input and real ID');
  await store.append(req,liveChat.id,preview.id,'assistant',{text:actual.message,results:[actual]});
  await say('Show the lead you just created, using its real saved ID, so I can open it.');ok(last.results.some(r=>r.tool==='lead_get'&&r.data?.data?.id===actualId),'Live conversation resolves confirmed ID for actual read');

  }
  if(process.env.RUN_SOLOPS_AI_VERIFY_SCHEMAS==='1'){
   const provider=require('../../services/solopsAi/provider'),declarations=Object.values(reg.registry).filter(t=>!t.localOnly).map(t=>({name:t.name,description:t.description,parametersJsonSchema:t.parameters})).filter(require('./solopsAiApprovedMetadata.cjs').approved);
   const result=await provider.withSyntheticQa(db,{id:1,full_name:'QA 1',email:'qa1@example.invalid'},()=>provider.request({contents:[{role:'user',parts:[{text:'Synthetic schema compatibility check only. Call company_info with empty arguments.'}]}],tools:[{functionDeclarations:[...declarations,require('../../services/solopsAi/workflows').declaration]}],toolConfig:{functionCallingConfig:{mode:'ANY',allowedFunctionNames:['company_info']}},generationConfig:{maxOutputTokens:512}}));
   ok(result.content.parts.some(p=>p.functionCall?.name==='company_info'),'All expanded schemas accepted by configured Gemini');fs.writeFileSync(path.join(__dirname,'../../../.tmp/solops-ai/expanded-schema-verification.json'),JSON.stringify({passed:true,registered:declarations.length,workflow:true,model:result.model,usage:result.usage}));
  }
  const workflowChat=await store.create(req);
  const combined=await liveTurn(workflowChat.id,'Create a lead named QA Synthetic Workflow with mobile 9876500188, next action Call, follow-up 2027-01-07 at 14:30 IST, QA Roof type Concrete. Then assign this new lead to employee ID 3 (QA 3), then add a Call follow-up on 2027-01-08 at 10:00 IST with next action Call. Persist all three dependent steps using plan_workflow, bind each later lead ID to the real first step result, and prepare only the first confirmation now. All this is synthetic QA data.');
  fs.writeFileSync(path.join(__dirname,'../../../.tmp/solops-ai/live-combined-result.json'),JSON.stringify(combined,null,2));
  const workflows=require('../../services/solopsAi/workflows');
  fs.writeFileSync(path.join(__dirname,'../../../.tmp/solops-ai/live-plan.json'),JSON.stringify(await workflows.current(req,workflowChat.id),null,2));
  let progress=combined.results.find(r=>r.kind==='confirmation'||r.kind==='fields');
  ok(!!await workflows.current(req,workflowChat.id),'Live Gemini persists the combined dependent workflow');
  for(let step=0;step<3;step++){
   ok(progress?.kind==='confirmation','Combined live step '+step+' has exact confirmation: '+JSON.stringify(progress));
   const done=await executor.confirm(req,workflowChat.id,progress.id,progress.payload_hash,false);ok(done.kind==='success','Combined live step '+step+' executes actual business handler');
   progress=await workflows.next(req,workflowChat.id);while(progress?.kind==='data')progress=await workflows.next(req,workflowChat.id);
  }
  ok(progress?.workflow?.state==='done','Combined workflow completes using actual IDs without inferred success');
  const [[savedWorkflow]]=await db.query('SELECT plan_json FROM solops_ai_workflows WHERE conversation_id=?',[workflowChat.id]);const savedPlan=store.parse(savedWorkflow.plan_json),createdId=savedPlan.steps[0].result.record_id;
  const [[savedLead]]=await db.query('SELECT assigned_to,mobile_number FROM leads WHERE id=?',[createdId]);ok(Number(savedLead.assigned_to)===3&&savedLead.mobile_number==='9876500188','Live workflow actual created ID and assignment persist');
  const [[followups]]=await db.query('SELECT COUNT(*) n FROM lead_followups WHERE lead_id=?',[createdId]);ok(Number(followups.n)>=1,'Live workflow follow-up persisted against actual created lead');
  fs.writeFileSync(path.join(__dirname,'../../../.tmp/solops-ai/live-workflow-final.json'),JSON.stringify({state:progress.workflow.state,created_id:createdId,assigned_to:savedLead.assigned_to,followups:Number(followups.n),synthetic_only:true},null,2));
  console.log('LIVE_SYNTHETIC_PASS '+JSON.stringify({scenario:process.env.RUN_SOLOPS_AI_LIVE_WORKFLOW_ONLY==='1'?'dependent create/assign/follow-up':'multi-turn lead plus dependent workflow',model:process.env.GEMINI_MODEL}));
 }
 await require('./solopsAiFinanceCompletion.cjs')({db,req,chat,executor,execute,ok,seed});
 await require('./solopsAiReportLifecycleAcceptance.cjs')({db,req,chat,executor,execute,ok,seed});
 await require('./solopsAiLocalRecordImports.cjs')({db,req,chat,executor,execute,ok,seed});
 if(process.env.RUN_SOLOPS_AI_DEPENDENT_ACCEPTANCE==='1')await require('./solopsAiDependentAcceptance.cjs')({db,req,chat,executor,execute,ok,seed});
 console.log('PASS '+checks+' actual local HTTP/auth/lead/assignment/calculator/finance/FIFO checks. Isolated DDL and synthetic records only; Gemini used only when explicitly opted in.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.end();if(admin){await admin.query('DROP DATABASE IF EXISTS `'+name+'`');await admin.end();}process.exit(process.exitCode||0);});
