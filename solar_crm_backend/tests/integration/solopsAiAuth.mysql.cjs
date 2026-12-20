// Real local HTTP/auth/CRM service adapter tests; isolated schema from repository DDL only.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const mysql=require('../../node_modules/mysql2/promise'),express=require('../../node_modules/express'),jwt=require('../../node_modules/jsonwebtoken');
const name='qa_solops_ai_auth_'+Date.now();let admin,db,server,checks=0;
process.env.JWT_SECRET='local-solops-ai-fixture-secret';process.env.INTEGRATION_ENCRYPTION_KEY='c'.repeat(64);
const ok=(value,label)=>{assert(value,label);checks++;};
(async()=>{
 admin=await mysql.createConnection({host:'127.0.0.1',port:3317,user:'root',multipleStatements:true});await admin.query('CREATE DATABASE `'+name+'`');
 db=mysql.createPool({host:'127.0.0.1',port:3317,user:'root',database:name,connectionLimit:8,multipleStatements:true});
 const ddl=fs.readFileSync(path.join(__dirname,'../../Database/solar_crm_master_template.sql'),'utf8').match(/CREATE TABLE[^;]+;/gi)||[];
 const c=await db.getConnection();try{await c.query('SET FOREIGN_KEY_CHECKS=0');for(const table of ddl)await c.query(table.replaceAll('utf8mb4_0900_ai_ci','utf8mb4_unicode_ci'));await c.query('SET FOREIGN_KEY_CHECKS=1');}finally{c.release();}
 const poolQuery=db.query.bind(db);db.query=async(...args)=>{try{return await poolQuery(...args);}catch(e){if(!['ER_DUP_FIELDNAME','ER_DUP_KEYNAME'].includes(e.code))console.error('Local QA pool SQL:',e.sqlMessage);throw e;}};const originalLease=db.getConnection.bind(db);db.getConnection=async()=>{const c=await originalLease();const q=c.query.bind(c);c.query=async(...args)=>{try{return await q(...args);}catch(e){console.error('Local QA SQL error:',e.sqlMessage);throw e;}};return c;};
 require.cache[require.resolve('../../config/db')]={exports:{db}};
 let companyStatus='Active',plan={id:1,has_reports:1};
 require.cache[require.resolve('../../config/masterDb')]={exports:{masterDb:{query:async sql=>sql.includes('FROM clients')?[[{status:companyStatus,plan_id:1}]]:[[plan]]}}};
 async function seed(table,input){const [cols]=await db.query('SHOW COLUMNS FROM `'+table+'`');const v={...input};for(const col of cols)if(col.Null==='NO'&&col.Default===null&&!/auto_increment|GENERATED/i.test(col.Extra)&&!(col.Field in v))v[col.Field]=col.Type.startsWith('enum(')?col.Type.match(/'([^']+)'/)[1]:/date|timestamp/.test(col.Type)?'2026-12-17':/int|decimal|float|double/.test(col.Type)?0:/json/.test(col.Type)?'{}':('QA-'+input.id+'-'+col.Field).slice(0,80);await db.query('INSERT INTO `'+table+'` SET ?',[v]);}
 for(const [id,role_name]of [[1,'Super Admin'],[2,'Manager'],[3,'Sales'],[4,'Engineer'],[5,'Finance'],[6,'Application Manager']])await seed('roles',{id,role_name,is_system:1,status:'Active'});
 for(const [id,role_id,manager_id]of [[1,1,null],[2,2,null],[3,3,2],[4,4,null],[5,5,null],[6,6,null],[7,3,null]])await seed('users',{id,role_id,manager_id,full_name:'QA '+id,email:`qa${id}@example.invalid`,status:'Active',is_deleted:0});
 const store=require('../../services/solopsAi/store'),executor=require('../../services/solopsAi/executor'),reg=require('../../services/solopsAi/registry');await store.ensure(db);
 await require('../../services/leadActivityTimeline').ensure(db);await require('../../services/field/workflow').ensure(db);await require('../../models/surveyModel').ensureSurveyTable(db);
 const req={db,clientInfo:{id:42},user:{id:1,role_id:1},body:{version:0,enabled:true,read_only:false,actions:true,roles:reg.ALL,categories:reg.CATEGORIES,daily_limit:500,user_daily_limit:100},query:{},planFeatures:plan};await store.saveConfig(req);

 const sessions=require('../../services/loginSessions');await sessions.ensure(db);
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.db=db;req.clientInfo={id:42,status:companyStatus};req.planFeatures=plan;next();});
 app.use(require('../../middleware/sessionGuard'));
 app.use('/api/solops-ai',require('../../routes/solopsAiRoutes'));
 app.use(require('../../middleware/portalContext'),require('../../middleware/managerContext'),require('../../middleware/engineerContext'));
 app.use('/api/leads',require('../../routes/leadRoutes'));app.use('/api/custom-fields',require('../../routes/customFieldRoutes'));app.use('/api/lead-config',require('../../routes/leadConfigRoutes'));
 app.use('/api/customers',require('../../routes/customerRoutes'));
 app.use('/api/audit',require('../../routes/auditRoutes'));app.use('/api/reports',require('../../routes/reportRoutes'));
 app.use('/api/integrations/aisensy',require('../../middleware/authMiddleware').verifyToken,require('../../routes/aisensyRoutes'));
 app.use('/api/profile',require('../../routes/profileRoutes'));app.use('/api/settings',require('../../routes/settingsRoutes'));
 server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
 const minted=new Map();
 async function sign(id=1,role_id=id,client_id=42,extra={}){const claims={id,role_id,client_id,sid:crypto.randomUUID(),sv:2,...extra};const token=jwt.sign(claims,process.env.JWT_SECRET,{expiresIn:'1h'});await sessions.create({db,body:{},get:()=> 'Local QA',socket:{remoteAddress:'127.0.0.1'}},jwt.decode(token),token);minted.set(token,jwt.decode(token));return token;}
 const tokens={};for(let id=1;id<=6;id++)tokens[id]=await sign(id);
 async function api(p,method='GET',body,token=tokens[1]){const response=await fetch(`http://127.0.0.1:${server.address().port}/api/solops-ai${p}`,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json',Host:'qa.solops.cloud'},body:body?JSON.stringify(body):undefined});return {status:response.status,data:await response.json()};}
 for(let id=1;id<=6;id++)ok((await api('/settings','GET',null,tokens[id])).status===200,'Actual session accepted for role '+id);
 ok((await api('/settings','GET',null,'')).status===401,'Missing credentials rejected');ok((await api('/settings','GET',null,'invalid')).status===401,'Invalid signed credentials rejected');
 const noSession=jwt.sign({id:1,role_id:1,client_id:42,sid:crypto.randomUUID(),sv:2},process.env.JWT_SECRET,{expiresIn:'1h'});ok((await api('/settings','GET',null,noSession)).status===401,'Valid JWT without actual session rejected');
 const revoked=await sign();await db.query('UPDATE login_sessions SET ended_ms=? WHERE id=?',[Date.now(),minted.get(revoked).sid]);ok((await api('/settings','GET',null,revoked)).status===401,'Revoked persisted session rejected');
 const expired=await sign();await db.query('UPDATE login_sessions SET expires_ms=? WHERE id=?',[Date.now()-1000,minted.get(expired).sid]);ok((await api('/settings','GET',null,expired)).status===401,'Expired persisted session rejected');
 const expiredJwt=jwt.sign({id:1,role_id:1,client_id:42,sid:crypto.randomUUID(),sv:2},process.env.JWT_SECRET,{expiresIn:-1});ok((await api('/settings','GET',null,expiredJwt)).status===401,'Expired JWT rejected before handler');
 await db.query("UPDATE users SET status='Inactive' WHERE id=3");ok((await api('/settings','GET',null,tokens[3])).status===401,'Disabled employee session rejected');await db.query("UPDATE users SET status='Active' WHERE id=3");
 await db.query('UPDATE users SET role_id=2 WHERE id=3');ok((await api('/settings','GET',null,tokens[3])).status===401,'Changed role invalidates previous session');await db.query('UPDATE users SET role_id=3 WHERE id=3');
 const wrongTenant=await sign(1,1,99);ok((await api('/settings','GET',null,wrongTenant)).status===403,'Cross-tenant signed session rejected');
 companyStatus='Suspended';ok((await api('/settings')).status===403,'Suspended company rejected');companyStatus='Active';
 plan.has_ai=0;ok((await api('/settings')).status===403,'Subscription entitlement enforced');plan.has_ai=1;
 const own=(await api('/conversations','POST',{})).data.data.id;ok(!!own,'Actual session creates private conversation');
 for(const suffix of ['', '/workflow'])ok((await api('/conversations/'+own+suffix,'GET',null,tokens[2])).status===404,'Other employee cannot read private conversation '+suffix);
 ok((await api('/conversations/'+own,'DELETE',null,tokens[2])).status===404,'Other employee cannot delete conversation');
 const headers={authorization:'Bearer '+tokens[1],host:'qa.solops.cloud'};Object.assign(req,{headers,socket:{localPort:server.address().port}});
 const args={customer_name:'QA Auth Lead',mobile_number:'9876500194',next_action:'Call',next_follow_up_date:'2027-01-11',next_follow_up_time:'11:00'};
 const prepare=()=>executor.prepare(req,own,'lead_create',args);
 let action=await prepare();ok(action.kind==='confirmation','Actual source draft prepared');
 const confirm=(a,token=tokens[1])=>api(`/conversations/${own}/actions/${a.id}/confirm`,'POST',{confirmed:true,payload_hash:a.payload_hash},token);
 ok((await confirm(action,tokens[2])).status===404,'Other employee cannot confirm owner preview');
 await db.query('UPDATE users SET role_id=2 WHERE id=1');ok((await confirm(action)).status===401,'Role change between preview and execution denied');await db.query('UPDATE users SET role_id=1 WHERE id=1');
 await db.query('UPDATE solops_ai_actions SET expires_ms=? WHERE id=?',[Date.now()-1,action.id]);ok((await confirm(action)).status===409,'Expired preview cannot execute');
 action=await prepare();const outcomes=await Promise.all([confirm(action),confirm(action)]);ok(outcomes.some(r=>r.data.data?.kind==='success'),'One concurrent confirmation performs actual operation');
 const [[n]]=await db.query("SELECT COUNT(*) n FROM leads WHERE customer_name='QA Auth Lead'");ok(Number(n.n)===1,'Concurrent confirmation persists one real lead');
 const replay=await confirm(action);ok(replay.data.data?.kind==='already_executed','Completed confirmation is not replayed');

 const otherLead=await seed('leads',{id:1990,customer_name:'QA Outside Scope',mobile_number:'9876500188',lead_source:'Website',status:'New Lead',assigned_to:7,is_deleted:0});
 const salesChat=(await api('/conversations','POST',{},tokens[3])).data.data.id;
 const sales={...req,user:{id:3,role_id:3},headers:{...headers,authorization:'Bearer '+tokens[3]}};
 await assert.rejects(()=>executor.prepare(sales,salesChat,'lead_get',{id:1990}),e=>[403,404].includes(e.status));checks++;
 const ownAction=await prepare();const cfg=await store.config(db);await api('/settings','PUT',{version:cfg.version,read_only:true});ok((await confirm(ownAction)).status===403,'Read-only control changed after preview prevents execution');const cfg2=await store.config(db);await api('/settings','PUT',{version:cfg2.version,read_only:false});
 for(let id=1;id<=6;id++){const r=await api('/tools','GET',null,tokens[id]);ok(r.status===200&&r.data.data.some(t=>t.name==='dashboard_overview'),'Current actual role receives authorised catalogue '+id);if(id>=3)ok(!r.data.data.some(t=>t.name==='lead_assign'),'Non-manager role cannot register lead assignment '+id);}
 const disclosure=require('../../services/solopsAi/provider');delete process.env.SOLOPS_AI_DATA_POLICY_APPROVED;delete process.env.SOLOPS_AI_DATA_POLICY_REVIEW_REFERENCE;
 const blocked=await api('/conversations/'+own+'/messages','POST',{request_id:crypto.randomUUID(),message:'Hello synthetic QA',context:{}});ok(blocked.status===503&&/policy/.test(blocked.data.message),'Production data is blocked before provider call without policy approval');
 ok((await api('/settings')).data.data.data_disclosure.approved===false,'Policy gate status shown to administrator');
 const [[actor]]=await db.query('SELECT id,full_name,email FROM users WHERE id=1');await disclosure.withSyntheticQa(db,actor,async()=>{disclosure.assertDisclosure();checks++;});
 await assert.rejects(()=>disclosure.withSyntheticQa(db,{full_name:'Customer',email:'customer@example.invalid'},async()=>{}),e=>e.status===403);checks++;
 ok(!disclosure.disclosureStatus().approved,'Synthetic scope does not leak outside callback');
 await require('./solopsAiAttachmentSessions.cjs')({db,seed,ok,api,sign,tokens,minted,plan,server,store,setCompanyStatus:value=>{companyStatus=value;}});
 console.log('PASS '+checks+' actual-session and disclosure assertions; no external provider calls.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.end();if(admin){await admin.query('DROP DATABASE IF EXISTS `'+name+'`');await admin.end();}process.exit(process.exitCode||0);});
