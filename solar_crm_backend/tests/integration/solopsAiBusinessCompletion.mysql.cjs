// Isolated real source-router/SQL tests. Auth identity is synthetic fixture input;
// these checks do not certify real-session authentication or live Gemini inference.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const mysql=require('../../node_modules/mysql2/promise'),express=require('../../node_modules/express');
process.env.JWT_SECRET='synthetic-business-fixture-only';
const name='qa_solops_business_'+Date.now();let admin,db,server,count=0;
const check=(condition,label)=>{assert(condition,label);count++;};
(async()=>{
 admin=await mysql.createConnection({host:'127.0.0.1',port:3317,user:'root',multipleStatements:true});await admin.query('CREATE DATABASE `'+name+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
 db=mysql.createPool({host:'127.0.0.1',port:3317,user:'root',database:name,multipleStatements:true,connectionLimit:4});
 const ddl=fs.readFileSync(path.join(__dirname,'../../Database/solar_crm_master_template.sql'),'utf8').match(/CREATE TABLE[^;]+;/gi)||[];
 const c=await db.getConnection();try{await c.query('SET FOREIGN_KEY_CHECKS=0');for(const sql of ddl)await c.query(sql.replaceAll('utf8mb4_0900_ai_ci','utf8mb4_unicode_ci'));await c.query('SET FOREIGN_KEY_CHECKS=1');}finally{c.release();}
 require.cache[require.resolve('../../config/db')]={exports:{db}};
 require.cache[require.resolve('../../config/masterDb')]={exports:{masterDb:{query:async()=>{throw Error('Master database network disabled in synthetic business fixture');}}}};
 require.cache[require.resolve('../../middleware/authMiddleware')]={exports:{verifyToken:(req,res,next)=>{const role=Number(req.get('x-qa-role')||req.get('authorization')?.match(/qa-fixture-(\d+)/)?.[1]||1);req.user={id:role,role_id:role,client_id:42};req.sessionUser=req.user;next();}}};
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.db=db;req.clientInfo={id:42};next();});app.use('/api/sales-workflow',require('../../routes/salesWorkflowRoutes'));
 for(const [prefix,file] of [['leads','leadRoutes'],['calendar','calendarRoutes'],['field-work','fieldWorkRoutes'],['projects','projectRoutes'],['calculator','calculatorRoutes'],['duplicates','duplicateRoutes'],['profile','profileRoutes'],['roles','roleRoutes']])app.use('/api/'+prefix,require('../../routes/'+file));
 server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 async function api(p,method='GET',body,role=1){const r=await fetch(`http://127.0.0.1:${server.address().port}/api/sales-workflow${p}`,{method,headers:{'content-type':'application/json','x-qa-role':String(role)},body:body?JSON.stringify(body):undefined});const text=await r.text();let data;try{data=JSON.parse(text);}catch{data={text};}return {status:r.status,data};}
 check((await api('/settings')).data.data.timezone==='Asia/Kolkata','actual source initializes timezone');
 check((await api('/settings','PUT',{timezone:'Asia/Dubai',discount_limit_pct:12})).status===200,'actual admin settings source succeeds');
 const [[saved]]=await db.query('SELECT * FROM crm_workflow_settings WHERE id=1');check(saved.timezone==='Asia/Dubai'&&Number(saved.discount_limit_pct)===12,'settings persisted in isolated SQL');
 check((await api('/settings','PUT',{timezone:'Asia/Kolkata',discount_limit_pct:1},2)).status===403,'source manager settings write denied');
 check((await api('/settings','PUT',{timezone:'Invalid/Zone',discount_limit_pct:1})).status===400,'source invalid timezone rejected');
 check((await api('/settings','PUT',{timezone:'Asia/Kolkata',discount_limit_pct:101})).status===400,'source invalid percentage rejected');
 check((await api('/settings','GET',null,4)).status===403,'engineer outside sales source denied');
 check((await api('/leads/999999')).status===404,'missing lead source rejected rather than simulated');
 check((await api('/actions')).status===200,'actual source queue reads empty isolated lead table');
 async function seed(table,input){const [cols]=await db.query('SHOW COLUMNS FROM `'+table+'`');const values={...input};for(const col of cols)if(col.Null==='NO'&&col.Default===null&&!/auto_increment|GENERATED/i.test(col.Extra)&&!(col.Field in values))values[col.Field]=col.Type.startsWith('enum(')?col.Type.match(/'([^']+)'/)[1]:/date|timestamp/.test(col.Type)?'2026-12-18':/int|decimal|float|double/.test(col.Type)?0:'QA synthetic';await db.query('INSERT INTO `'+table+'` SET ?',[values]);}
 await seed('roles',{id:1,role_name:'Super Admin',status:'Active'});await seed('users',{id:1,role_id:1,full_name:'QA synthetic actor',email:'qa@example.invalid',status:'Active',is_deleted:0});
 await seed('leads',{id:1,customer_name:'QA synthetic lead',mobile_number:'9876543210',status:'New Lead',is_deleted:0,assigned_to:1});
 const action={call_outcome:'Note only',followup_type:'Note',note:'Synthetic source action verification',next_action:'QA next discussion',next_follow_up_date:'2027-01-03',next_follow_up_time:'10:15'};
 const result=await api('/leads/1/action','POST',action);check(result.status===200,'actual discussion write succeeds: '+JSON.stringify(result));
 const [[followup]]=await db.query('SELECT * FROM lead_followups WHERE lead_id=1 ORDER BY id DESC LIMIT 1');check(followup.note===action.note&&followup.call_outcome==='Note only','actual followup persisted');
 const [[lead]]=await db.query('SELECT status,next_action FROM leads WHERE id=1');check(lead.status==='New Lead'&&lead.next_action===action.next_action,'discussion preserves status and updates next action');
 check((await api('/leads/1/action','POST',{...action,status_after_followup:'Won'})).status===409,'source rejects hidden status transition');
 const states=require('../../services/solar/stateValues');const state=(await states.list(db)).find(r=>r.state==='Rajasthan');
 const stateInput={revision:state.revision,units_per_kw_year:1500,residential:8,commercial:9,industrial:10,source:'QA synthetic approved fixture',generation_source:'QA synthetic',tariff_source:'QA synthetic',reference_city:'QA city'};
 const updated=await states.update(db,'Rajasthan',stateInput,1);check(updated.revision===state.revision+1,'actual versioned state source persisted');
 await assert.rejects(()=>states.update(db,'Rajasthan',stateInput,1),e=>e.status===409);count++;
 await assert.rejects(()=>states.update(db,'Rajasthan',{...stateInput,revision:updated.revision,source:''},1),e=>e.status===400);count++;
 let calculationResponse,status=200;
 await require('../../controllers/calculatorController').saveCalculation({db,user:{id:1},body:{calc_mode:'bill',state:'Rajasthan',monthly_bill:2400,property_type:'Residential',panel_wattage:550}}, {status(value){status=value;return this;},json(value){calculationResponse=value;return this;}});
 check(status<300&&calculationResponse?.success===true,'actual deterministic saved calculation source succeeds: '+JSON.stringify(calculationResponse));
 const [[calculation]]=await db.query('SELECT * FROM solar_calculations ORDER BY id DESC LIMIT 1');check(calculation.lead_id===null&&Number(calculation.created_by)===1&&Number(calculation.panel_count)>0,'saved calculation contains engine result and real ID without arbitrary lead linking');
 const undo=require('../../services/leadDeleteUndo'),requestId=require('node:crypto').randomUUID();await seed('leads',{id:2,lead_code:'QA-UNDO-2',customer_name:'QA undo lead',mobile_number:'9876543211',status:'New Lead',is_deleted:0,assigned_to:1});
 const undoRequest={db,user:{id:1,role_id:1},clientInfo:{id:42},params:{id:2,actionId:requestId},body:{request_id:requestId}};
 const pending=await undo.request(undoRequest);check(pending.state==='pending','actual source produces owned pending delete');
 await assert.rejects(()=>undo.undo({...undoRequest,user:{id:2,role_id:2}}),e=>e.status===404);count++;
 const restored=await undo.undo(undoRequest);const [[restoredLead]]=await db.query('SELECT is_deleted FROM leads WHERE id=2');check(restored.state==='undone'&&restoredLead.is_deleted===0,'actual transactional undo restores owned synthetic lead');
 if(process.env.RUN_SOLOPS_AI_BUSINESS_LIVE==='1'||process.env.RUN_SOLOPS_AI_BUSINESS_SOURCE==='1'){
  await seed('roles',{id:2,role_name:'Manager',status:'Active'});await seed('users',{id:2,role_id:2,full_name:'QA manager',username:'qa-manager-2',email:'qa2@example.invalid',status:'Active',is_deleted:0});
  await seed('quotations',{id:900,lead_id:1,quotation_number:'QA-RELATED-900',status:'Draft'});
  await seed('lead_activity_logs',{id:900,lead_id:1,action_type:'Quotation Created',related_type:'quotation',related_id:900,is_deleted:0});
  const store=require('../../services/solopsAi/store'),registry=require('../../services/solopsAi/registry');await store.ensure(db);
  const req={db,clientInfo:{id:42},user:{id:1,client_id:42,role_id:1,portal_role:'admin'},portalRole:'admin',headers:{authorization:'Bearer qa-fixture-1',host:'qa.solops.cloud'},socket:{localPort:server.address().port},planFeatures:{has_reports:1},body:{version:0,enabled:true,read_only:false,actions:true,roles:registry.ALL,categories:registry.CATEGORIES,daily_limit:500,user_daily_limit:100}};await store.saveConfig(req);
  const current=(await states.list(db)).find(r=>r.state==='Rajasthan');
  const cases={sales_workflow_settings:{},sales_workflow_view:{view:'lead',id:1},sales_discussion_record:{id:1,...action},sales_workflow_settings_save:{timezone:'Asia/Kolkata',discount_limit_pct:12},field_work_choices:{view:'materials'},project_planning_overview:{view:'statistics'},lead_related_activity:{id:1,entryId:900},calendar_employee_choices:{},lead_occasion_events:{filter:'today'},calculator_record_save:{calc_mode:'bill',state:'Rajasthan',monthly_bill:2400,property_type:'Residential',panel_wattage:550},calculator_state_save:{state:'Rajasthan',...stateInput,revision:current.revision},duplicate_record_view:{view:'check',phone:'9876543210'},my_business_profile:{},company_role_directory:{view:'roles'}};
  await require('../../models/surveyModel').ensureSurveyTable(db);await require('../../services/field/workflow').ensure(db);
  const transport=require('../../services/solopsAi/transport');
  const originalQuery=db.query.bind(db);db.query=async(...args)=>{try{return await originalQuery(...args);}catch(error){if(error.code==='ER_BAD_FIELD_ERROR')console.error('Synthetic fixture missing column:',error.sqlMessage);throw error;}};await transport.dispatch(req,registry.get('lead_get'),{id:1});check(true,'Actual lead snapshot supports discussion preview');
  for(const [tool,args] of Object.entries(cases))if(registry.get(tool).method==='GET'){await transport.dispatch(req,registry.get(tool),args);check(true,'Actual business reader '+tool);}
  const verify=async(r,c,label)=>process.env.RUN_SOLOPS_AI_BUSINESS_LIVE==='1'?require('./solopsAiLiveCapability.cjs')(r,c,label):[];const selected=process.env.SOLOPS_AI_BUSINESS_LIVE_ONLY?.split(',');const filtered=selected?Object.fromEntries(Object.entries(cases).filter(([name])=>selected.includes(name))):cases;const results=await verify(req,filtered,'business-completion');
  const manager={...req,user:{id:2,client_id:42,role_id:2,portal_role:'manager'},portalRole:'manager',headers:{...req.headers,authorization:'Bearer qa-fixture-2'}};await transport.dispatch(manager,registry.get('manager_team_followups'),{});check(true,'Actual manager team followups');if(!selected||selected.includes('manager_team_followups'))results.push(...await verify(manager,{manager_team_followups:{}},'business-manager'));
  const undoId=require('node:crypto').randomUUID();await undo.request({...undoRequest,body:{request_id:undoId},params:{id:2}});if(!selected||selected.includes('lead_delete_undo'))results.push(...await verify(req,{lead_delete_undo:{actionId:undoId}},'business-undo'));
  if(process.env.RUN_SOLOPS_AI_BUSINESS_LIVE==='1')fs.writeFileSync(path.resolve(__dirname,'../../../.tmp/solops-ai/business-'+(selected?'retry':'all')+'-live.json'),JSON.stringify({synthetic_only:true,write_previews_not_confirmed:true,results},null,2));if(process.env.RUN_SOLOPS_AI_BUSINESS_LIVE==='1')check(results.length===(selected?selected.length:16)&&results.every(r=>r.passed),'All selected live business cases pass');
 }

 console.log(JSON.stringify({checks:count,database:name,real_source_router:true,real_database:true,live_provider:process.env.RUN_SOLOPS_AI_BUSINESS_LIVE==='1'}));
})().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.end();if(admin){await admin.query('DROP DATABASE IF EXISTS `'+name+'`');await admin.end();}});







