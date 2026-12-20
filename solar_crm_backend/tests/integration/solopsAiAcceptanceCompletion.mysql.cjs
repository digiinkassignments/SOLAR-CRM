// Actual isolated source HTTP + SQL. Synthetic fixture authentication only;
// provider adapters are controlled and no external recipient is contacted.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const mysql=require('../../node_modules/mysql2/promise'),express=require('../../node_modules/express');
const name='qa_solops_acceptance_'+Date.now();let admin,db,server,checks=0,graphCalls=0,testSends=0;
const originalFetch=global.fetch,check=(ok,label)=>{assert(ok,label);checks++;};
process.env.JWT_SECRET='synthetic-acceptance-only';process.env.INTEGRATION_ENCRYPTION_KEY='e'.repeat(64);
(async()=>{
 admin=await mysql.createConnection({host:'127.0.0.1',port:3317,user:'root',multipleStatements:true});await admin.query('CREATE DATABASE `'+name+'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
 db=mysql.createPool({host:'127.0.0.1',port:3317,user:'root',database:name,multipleStatements:true,connectionLimit:4});
 const originalQuery=db.query.bind(db);db.query=async(...args)=>{try{return await originalQuery(...args);}catch(error){if(error.code==='ER_BAD_FIELD_ERROR')console.error('Synthetic schema prerequisite:',error.sqlMessage);throw error;}};
 const ddl=fs.readFileSync(path.join(__dirname,'../../Database/solar_crm_master_template.sql'),'utf8').match(/CREATE TABLE[^;]+;/gi)||[],c=await db.getConnection();try{await c.query('SET FOREIGN_KEY_CHECKS=0');for(const sql of ddl)await c.query(sql.replaceAll('utf8mb4_0900_ai_ci','utf8mb4_unicode_ci'));await c.query('SET FOREIGN_KEY_CHECKS=1');}finally{c.release();}
 require.cache[require.resolve('../../config/db')]={exports:{db}};
 require.cache[require.resolve('../../config/masterDb')]={exports:{masterDb:{query:async()=>{throw Error('Master network blocked');}}}};
 require.cache[require.resolve('../../middleware/authMiddleware')]={exports:{verifyToken:(req,res,next)=>next()}};
 const app=express();app.use(express.json());app.use((req,res,next)=>{const id=Number(req.get('x-qa-role')||req.get('authorization')?.match(/qa-fixture-(\d+)/)?.[1]||1);req.db=db;req.clientInfo={id:42};req.user={id,role_id:id,client_id:42};req.sessionUser=req.user;next();});
 for(const [prefix,file] of [['audit','auditRoutes'],['profile','profileRoutes'],['settings','settingsRoutes'],['leads','leadRoutes'],['duplicates','duplicateRoutes'],['subsidy','subsidyRoutes'],['integrations','integrationRoutes']])app.use('/api/'+prefix,require('../../routes/'+file));
 // The normal application mounts these before the generic integration router.
 app.use('/api/integrations/meta_ads',require('../../routes/metaLeadAdsRoutes'));app.use('/api/integrations/aisensy',require('../../routes/aisensyRoutes'));
 app.use((e,req,res,next)=>res.status(e.status||500).json({success:false,message:e.message}));
 server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));});
 async function api(p,method='GET',body,role=1){const r=await fetch(`http://127.0.0.1:${server.address().port}/api${p}`,{method,headers:{'content-type':'application/json','x-qa-role':String(role)},body:body?JSON.stringify(body):undefined});let data;try{data=await r.json();}catch{data={};}return {status:r.status,data};}
 async function seed(table,input){const[cols]=await db.query('SHOW COLUMNS FROM `'+table+'`');const v={...input};for(const col of cols)if(col.Null==='NO'&&col.Default===null&&!/auto_increment|GENERATED/i.test(col.Extra)&&!(col.Field in v))v[col.Field]=col.Type.startsWith('enum(')?col.Type.match(/'([^']+)'/)[1]:/date|timestamp/.test(col.Type)?'2026-12-18':/int|decimal|float|double/.test(col.Type)?0:'QA-'+input.id+'-'+col.Field;await db.query('INSERT INTO `'+table+'` SET ?',[v]);}
 for(const id of [1,2,3,6]){await seed('roles',{id,role_name:id===1?'Super Admin':id===6?'Application Manager':id===2?'Manager':'Sales',status:'Active'});await seed('users',{id,role_id:id,full_name:'QA actor '+id,email:`qa${id}@example.invalid`,status:'Active',is_deleted:0,profile_image:id===1?'qa-synthetic-photo.jpg':null});}
 for(const id of [1,2,3,4,5])await seed('leads',{id,lead_code:'QA-ACCEPT-'+id,customer_name:'QA Synthetic '+id,mobile_number:id<3?'9876543200':String(9876543200+id),status:'New Lead',assigned_to:1,is_deleted:0});
 await require('../../models/surveyModel').ensureSurveyTable(db);
 const {get}=require('../../services/solopsAi/registry'),transport=require('../../services/solopsAi/transport'),access=require('../../services/solopsAi/acceptanceAccess');
 const req={db,user:{id:1,role_id:1},portalRole:'admin',clientInfo:{id:42},headers:{authorization:'Bearer qa-fixture-1',host:'qa.solops.cloud'},socket:{localPort:server.address().port}};
 const store=require('../../services/solopsAi/store'),registry=require('../../services/solopsAi/registry'),executor=require('../../services/solopsAi/executor');await store.ensure(db);
 req.user.client_id=42;req.user.portal_role='admin';req.planFeatures={has_reports:1};req.body={version:0,enabled:true,read_only:false,actions:true,roles:registry.ALL,categories:registry.CATEGORIES,daily_limit:500,user_daily_limit:100};await store.saveConfig(req);
 const results=[];async function run(tool,args){const definition=get(tool);assert(definition,'Registered '+tool);await access(req,definition,args);const snapshot=await access.snapshot(req,definition,args),chat=await store.create(req);const preview=await executor.prepare(req,chat.id,tool,args);
  let completed=preview;if(definition.risk!=='read'){check(preview.kind==='confirmation','real confirmation preview '+tool);completed=await executor.confirm(req,chat.id,preview.id,preview.payload_hash,true);check(completed.kind==='success','confirmed actual source succeeds '+tool+': '+JSON.stringify(completed));const repeat=await executor.confirm(req,chat.id,preview.id,preview.payload_hash,true);check(repeat.kind==='already_executed','confirmation single-use '+tool);}
  else check(preview.kind==='data','real read executor '+tool);
  results.push({tool,result:'actual_business_success',executor:true,confirmation:definition.risk!=='read',snapshot:!!snapshot});check(true,'actual source '+tool);return completed.data;}
 // Set up audit storage only in this disposable database; never install triggers.
 await require('../../services/auditLedger').ensure(db);
 await db.query('CREATE TABLE crm_audit_coverage(table_name VARCHAR(128) PRIMARY KEY,state VARCHAR(24),checked_ms BIGINT,error_code VARCHAR(80))');
 await db.query('CREATE TABLE crm_audit_rows(id INT PRIMARY KEY,request_id VARCHAR(36),occurred_ms BIGINT,actor_id INT,actor_name VARCHAR(160),actor_role VARCHAR(100),table_name VARCHAR(128),operation VARCHAR(16),record_key VARCHAR(100),database_user VARCHAR(100),connection_id INT,old_values JSON,new_values JSON,changed_fields JSON)');
 await db.query("INSERT INTO crm_audit_rows VALUES(1,NULL,?,1,'QA Admin','Admin','leads','UPDATE','1','PRIVATE_DB_USER',1,'{}','{}','[]')",[Date.now()]);
 await db.query("INSERT INTO crm_audit_events(request_id,occurred_ms,actor_id,actor_name,module,action,method,route,outcome,details) VALUES(?, ?,1,'QA Admin','leads','QA change','PUT','/api/private','Success',?)",[crypto.randomUUID(),Date.now(),JSON.stringify({password:'PRIVATE_SECRET'})]);
 for(const view of ['events','changes','event','change','capture_health']){const r=await run('audit_history_view',{view,id:1});check(!JSON.stringify(r).includes('PRIVATE_'),'audit projection '+view);}
 check((await api('/audit','GET',null,2)).status===403,'source nonadmin audit denied');
 const staleChat=await store.create(req),stalePhoto=await executor.prepare(req,staleChat.id,'my_profile_photo_remove',{});await db.query("UPDATE users SET profile_image='replacement-QA.jpg' WHERE id=1");await assert.rejects(executor.confirm(req,staleChat.id,stalePhoto.id,stalePhoto.payload_hash,true),e=>e.status===409);check(true,'changed actual photo invalidates stored preview');
 await run('my_profile_photo_remove',{});const [[photo]]=await db.query('SELECT profile_image FROM users WHERE id=1');check(photo.profile_image===null,'photo actually removed');
 const tax=await api('/settings/gst-rules');const residential=tax.data.data.find(r=>r.customer_type==='Residential');await run('customer_tax_policy_save',{type:'Residential',version:residential.version,gst_applicable:!residential.gst_applicable,ca_confirmed:true,acknowledgement_name:'QA Human'});
 check((await api('/settings/gst-rules/Commercial','PUT',{version:1,gst_applicable:false},2)).status===403,'source manager tax write denied');
 await run('meta_mapping_preview',{settings:{pages:[{id:'123',name:'QA Page'}],form_mode:'all',mapping:{customer_name:'full_name',mobile_number:'phone_number'}},fields:[{name:'full_name',values:['QA Person']},{name:'phone_number',values:['9876543299']}]});
 global.fetch=async(input,options)=>{const u=new URL(String(input));if(u.hostname==='graph.facebook.com'){graphCalls++;return {ok:true,status:200,json:async()=>({id:'123',name:'QA Page'})};}if(u.hostname==='backend.aisensy.com'){testSends++;return {ok:true,status:200,json:async()=>({success:true})};}if(u.hostname==='generativelanguage.googleapis.com'&&(process.env.RUN_SOLOPS_AI_ACCEPTANCE_LIVE==='1'||process.env.RUN_SOLOPS_AI_FINAL_LIVE==='1'))return originalFetch(input,options);if(u.hostname!=='127.0.0.1')throw Error('External delivery/network blocked');return originalFetch(input,options);};
 const security=require('../../utils/integrationSecurity');await api('/integrations');await db.query("INSERT INTO crm_integrations(provider,config_json,secrets_encrypted,enabled) VALUES('meta_ads',?,?,1)",[JSON.stringify({api_version:'v26.0',page_id:'123'}),security.encrypt({access_token:'QA_NOT_REAL'},'42:meta_ads')]);await run('provider_connection_check',{provider:'meta_ads'});
 const aisensy=require('../../services/aisensy');await aisensy.ensure(db);await db.query('INSERT INTO crm_aisensy_settings(id,config_json,secret_encrypted,enabled,version,cursor_json) VALUES(1,?,?,0,?,?)',[JSON.stringify(aisensy.validate({consent_confirmed:true,mappings:{welcome:{enabled:true,campaign:'QA Campaign',params:['name']}}})),security.encrypt({api_key:'QA_NOT_REAL_KEY'},'42:aisensy'),crypto.randomUUID(),'{}']);
 const sendArgs={to:'9876543299',kind:'welcome',request_id:crypto.randomUUID(),consent:true,values:{name:'QA Recipient'}};await run('aisensy_test_message',sendArgs);await transport.dispatch(req,get('aisensy_test_message'),sendArgs);check(testSends===1,'source AiSensy deduplicates request');check(graphCalls===1,'one controlled graph read');
 try{const rows=await require('../../models/leadModel').getLeadById(3,db);await require('../../services/duplicateRecords').decorate(db,'lead',rows);await require('../../services/leadCardActivity').decorate(db,rows,1);await require('../../services/leadAlerts').decorate(db,rows);}catch(error){console.error('Synthetic lead snapshot prerequisite:',error.sqlMessage||error.message);throw error;}
 const del=await run('lead_delete_request',{id:3,request_id:crypto.randomUUID()});check(del.data.state==='pending','actual undo countdown started');await require('../../services/leadDeleteUndo').undo({...req,params:{actionId:del.data.id}});
 await run('lead_lifecycle_delete',{operation:'one',id:4});const [[deleted]]=await db.query('SELECT COUNT(*) n FROM leads WHERE id=4');check(deleted.n===0,'actual eligible lead deleted');
 const greeting=await run('lead_occasion_greeting',{lead_id:5,wish_type:'birthday',channel:'whatsapp',custom_message:'QA explicit greeting',subject:'QA Birthday'});check(greeting.whatsapp_url.startsWith('https://wa.me/'),'actual WhatsApp preparation link, not delivery');
 await run('duplicate_lead_merge',{source_id:2,target_id:1,confirm:true,reason:'QA duplicate'});const [[merged]]=await db.query('SELECT is_deleted FROM leads WHERE id=2');check(merged.is_deleted===1,'source lead merge persisted');
 await api('/subsidy/list');await run('subsidy_reconciliation_view',{});
 await db.query("INSERT INTO customer_documents(lead_id,document_type,file_name,file_url,verification_status) VALUES(1,'electricity_bill','QA.pdf','/uploads/QA.pdf','pending')");const [[doc]]=await db.query('SELECT id FROM customer_documents ORDER BY id DESC LIMIT 1');
 await run('subsidy_document_review',{docId:doc.id,verification_status:'verified'});const [[verified]]=await db.query('SELECT verification_status FROM customer_documents WHERE id=?',[doc.id]);check(verified.verification_status==='verified','actual document human-review status persisted');
 await db.query("INSERT INTO subsidy_rejection_logs(lead_id,stage_at_rejection,rejection_category,rejection_reason,fix_task,fix_status) VALUES(1,'registered','QA category','QA reason','QA actual fix','pending')");const [[fix]]=await db.query('SELECT id FROM subsidy_rejection_logs ORDER BY id DESC LIMIT 1');await run('subsidy_fix_resolve',{id:fix.id});const [[resolved]]=await db.query('SELECT fix_status FROM subsidy_rejection_logs WHERE id=?',[fix.id]);check(resolved.fix_status==='resolved','actual fix resolved');
 for(const endpoint of ['/subsidy/verify-doc/'+doc.id,'/subsidy/resolve-fix/'+fix.id])check((await api(endpoint,'PUT',{verification_status:'pending'},3)).status===403,'source sales cannot edit subsidy');
 const covered=new Set(results.map(r=>r.tool));check(covered.size===13,'all thirteen new capabilities executed through actual source HTTP');
 if(process.env.RUN_SOLOPS_AI_FINAL_SOURCE==='1')await require('./solopsAiFinalCompletion.cjs')({db,app,server,seed,req,api});
 if(process.env.RUN_SOLOPS_AI_ACCEPTANCE_LIVE==='1'){
  // Fresh eligible synthetic records. Gemini previews never confirm these writes.
  await db.query("UPDATE users SET profile_image='qa-live-photo.jpg' WHERE id=1");
  for(const id of [6,7,8,9])await seed('leads',{id,lead_code:'QA-LIVE-'+id,customer_name:'QA Live Synthetic '+id,mobile_number:id>=8?'9876543288':String(9876543200+id),status:'New Lead',assigned_to:1,is_deleted:0});
  await db.query("INSERT INTO subsidy_rejection_logs(lead_id,stage_at_rejection,rejection_category,rejection_reason,fix_task,fix_status) VALUES(1,'registered','QA live category','QA live reason','QA live completed human task','pending')");const [[liveFix]]=await db.query('SELECT id FROM subsidy_rejection_logs ORDER BY id DESC LIMIT 1');
  const rules=(await api('/settings/gst-rules')).data.data,current=rules.find(r=>r.customer_type==='Residential');
  const registry=require('../../services/solopsAi/registry'),store=require('../../services/solopsAi/store');await store.ensure(db);
  const liveReq={...req,user:{...req.user,client_id:42,portal_role:'admin'},planFeatures:{has_reports:1}};
  const cases={
   audit_history_view:{view:'changes',limit:10},my_profile_photo_remove:{},
   customer_tax_policy_save:{type:'Residential',version:current.version,gst_applicable:!current.gst_applicable,ca_confirmed:true,acknowledgement_name:'QA Synthetic Human'},
   meta_mapping_preview:{settings:{pages:[{id:'123',name:'QA Synthetic Page'}],form_mode:'all',mapping:{customer_name:'full_name',mobile_number:'phone_number'}},fields:[{name:'full_name',values:['QA Synthetic Person']},{name:'phone_number',values:['9876543299']}]},
   provider_connection_check:{provider:'meta_ads'},aisensy_test_message:{...sendArgs,request_id:crypto.randomUUID()},
   lead_delete_request:{id:6,request_id:crypto.randomUUID()},lead_lifecycle_delete:{operation:'one',id:7},
   lead_occasion_greeting:{lead_id:5,wish_type:'birthday',channel:'whatsapp',custom_message:'QA synthetic birthday greeting',subject:'QA synthetic birthday'},
   duplicate_lead_merge:{source_id:8,target_id:9,confirm:true,reason:'QA synthetic duplicate'},
   subsidy_reconciliation_view:{},subsidy_document_review:{docId:doc.id,verification_status:'pending'},subsidy_fix_resolve:{id:liveFix.id}
  };
  const selected=process.env.SOLOPS_AI_ACCEPTANCE_LIVE_ONLY?.split(','),filtered=selected?Object.fromEntries(Object.entries(cases).filter(([tool])=>selected.includes(tool))):cases;
  const liveResults=await require('./solopsAiLiveCapability.cjs')(liveReq,filtered,'acceptance-completion');
  check(liveResults.length===Object.keys(filtered).length&&liveResults.every(r=>r.passed),'all selected approved acceptance live cases pass');
  fs.writeFileSync(path.resolve(__dirname,'../../../.tmp/solops-ai/acceptance-completion-live-summary.json'),JSON.stringify({synthetic_only:true,write_previews_not_confirmed:true,results:liveResults},null,2));
 }
 const output={checks,capabilities:covered.size,controlled_graph_requests:graphCalls,controlled_aisensy_acceptances:testSends,external_delivery:false,live_gemini:process.env.RUN_SOLOPS_AI_ACCEPTANCE_LIVE==='1',synthetic_fixture_auth:true,results};fs.mkdirSync(path.resolve(__dirname,'../../../.tmp/solops-ai'),{recursive:true});fs.writeFileSync(path.resolve(__dirname,'../../../.tmp/solops-ai/acceptance-completion-source.json'),JSON.stringify(output,null,2));console.log(JSON.stringify(output));
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;}).finally(async()=>{global.fetch=originalFetch;if(process.env.RUN_SOLOPS_AI_FINAL_SOURCE==='1'&&global.__solarReportExportWorker){clearInterval(global.__solarReportExportWorker);delete global.__solarReportExportWorker;}if(server)await new Promise(r=>server.close(r));if(db)await db.end();if(admin){await admin.query('DROP DATABASE IF EXISTS `'+name+'`');await admin.end();}});
