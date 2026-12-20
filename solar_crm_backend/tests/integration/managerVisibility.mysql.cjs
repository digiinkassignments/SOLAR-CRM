const assert=require('node:assert/strict'),path=require('node:path');
if(process.env.RUN_MANAGER_VISIBILITY_MYSQL_QA!=='1'){console.log('Set RUN_MANAGER_VISIBILITY_MYSQL_QA=1 to run disposable-schema QA.');process.exit(0)}
const root=process.argv[2]||path.resolve(__dirname,'../..');require(path.join(root,'node_modules/dotenv')).config({path:process.env.QA_ENV_PATH||path.join(root,'.env'),quiet:true});
const mysql=require(path.join(root,'node_modules/mysql2/promise'));
const scratch='qa_manager_visibility_'+Date.now();let admin,db,server;let checks=0;
(async()=>{
const config={host:process.env.DB_HOST,user:process.env.DB_USER,password:process.env.DB_PASSWORD};
admin=await mysql.createConnection(config);assert.match(scratch,/^qa_manager_visibility_\d+$/);
await admin.query(`CREATE DATABASE \`${scratch}\``);db=mysql.createPool({...config,database:scratch,connectionLimit:5});
const [tables]=await admin.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA='db_client_001' AND TABLE_TYPE='BASE TABLE'");
for(const row of tables){const t=row.TABLE_NAME;assert.match(t,/^\w+$/);await admin.query(`CREATE TABLE \`${scratch}\`.\`${t}\` LIKE db_client_001.\`${t}\``)}
async function seed(table,input){const [cols]=await db.query(`SHOW COLUMNS FROM \`${table}\``);const d={...input};for(const c of cols)if(c.Null==='NO'&&c.Default===null&&!c.Extra.includes('auto_increment')&&!(c.Field in d))d[c.Field]=c.Type.startsWith('enum(')?c.Type.match(/'([^']+)'/)[1]:/date|timestamp/.test(c.Type)?'2026-12-01':/int|decimal|float|double/.test(c.Type)?0:/json/.test(c.Type)?'{}':`qa-${input.id}-${c.Field}`.slice(0,Number(c.Type.match(/\((\d+)\)/)?.[1]||80));await db.query(`INSERT INTO \`${table}\` SET ?`,[d])}
for(const [id,role_name] of [[1,'Super Admin'],[2,'Manager'],[3,'Sales']])await seed('roles',{id,role_name,is_system:1,status:'Active'});
for(const [id,role_id,manager_id]of [[1,1,null],[2,2,null],[3,3,2],[4,3,null]])await seed('users',{id,role_id,manager_id,status:'Active',is_deleted:0,email:`qa${id}@example.invalid`,full_name:'QA '+id});
const express=require(path.join(root,'node_modules/express')),jwt=require(path.join(root,'node_modules/jsonwebtoken'));
process.env.JWT_SECRET='isolated-manager-conversion-test';const app=express();app.use(express.json());
// Only the test server injects validated authentication; all routes use the disposable empty QA schema.
app.use((req,res,next)=>{req.db=db;req.clientInfo={id:42};req.sessionValidated=true;next()});app.use(require(path.join(root,'middleware/managerContext')));
app.use('/api/customers',require(path.join(root,'routes/customerRoutes')));app.use('/api/projects',require(path.join(root,'routes/projectRoutes')));
server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s))});
const token=(id=2,role_id=2,client_id=42)=>jwt.sign({id,role_id,client_id},process.env.JWT_SECRET,{expiresIn:'5m'});
async function request(url,body,who=token()){const r=await fetch(`http://127.0.0.1:${server.address().port}/api${url}`,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+who,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const j=await r.json();return{status:r.status,...j}}
let r=await request('/customers/bulk-import',{request_key:'manager-conversion-qa-0001',rows:[{customer_name:'Imported One',mobile_number:'9876510001',assigned_to:3,plant_size_kw:5},{customer_name:'Imported Two',mobile_number:'9876510002',assigned_to:3,plant_size_kw:7},{customer_name:'Needs Capacity',mobile_number:'9876510003',assigned_to:3}]});assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.data.imported,3);checks++;
const [customers]=await db.query('SELECT id FROM customers ORDER BY id');const ids=customers.map(x=>x.id);
await seed('customers',{id:999,customer_code:'QA-OTHER',customer_name:'Other team',mobile_number:'9876510999',assigned_to:4,status:'Active'});
r=await request('/customers/directory');assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.data.rows.length,4);checks++;
r=await request('/customers/directory?scope=mine');assert.equal(r.data.rows.length,0);checks++;
r=await request('/customers/bulk-convert-to-project',{customer_ids:[ids[0],ids[1],ids[2],999]});assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.data.created.length,2,JSON.stringify(r));assert.equal(r.data.errors.length,2);checks++;
const p=r.data.created[0].project.id;
const [[saved]]=await db.query('SELECT customer_id,lead_id,system_capacity_kw FROM projects WHERE id=?',[p]);assert.equal(saved.customer_id,ids[0]);assert.equal(saved.lead_id,null);assert.equal(Number(saved.system_capacity_kw),5);checks++;
r=await request('/customers/'+ids[0]+'/convert-to-project',{});assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.existing,true);checks++;
r=await request('/customers/'+ids[2]+'/convert-to-project',{system_capacity_kw:4});assert.equal(r.status,201,JSON.stringify(r));checks++;
r=await request('/projects');assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.data.total,3);checks++;
r=await request('/projects/'+p);assert.equal(r.status,200,JSON.stringify(r));checks++;
r=await request('/customers/'+ids[0]);assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.data.projects.length,1);checks++;
r=await request('/customers/999/convert-to-project',{system_capacity_kw:4});assert.equal(r.status,404);checks++;
r=await request('/customers/bulk-convert-to-project',{customer_ids:[null]});assert.equal(r.status,400);checks++;
r=await request('/customers/bulk-convert-to-project',{customer_ids:[ids[0]]},token(3,3));assert.equal(r.status,403);checks++;
r=await request('/customers/directory',undefined,token(2,2,43));assert.equal(r.status,403);checks++;
await seed('projects',{id:999,customer_id:999,project_uuid:'PRJ-OTHER',project_number:'QA-OTHER',customer_name:'Other project',is_deleted:0});
r=await request('/projects/999');assert.equal(r.status,404);checks++;
r=await request('/projects');assert.equal(r.data.total,3);checks++;

// Customers: same visible set, search, counters and financial summaries; writes remain scoped.
const adminList=await request('/customers/directory',undefined,token(1,1));
const managerList=await request('/customers/directory');
assert.deepEqual(managerList.data.totals,adminList.data.totals);assert.deepEqual(managerList.data.cards,adminList.data.cards);checks++;
let search=await request('/customers/directory?search=Other');assert.equal(search.data.rows.length,1);checks++;
r=await request('/customers/999');assert.equal(r.status,200,JSON.stringify(r));checks++;
await seed('customers',{id:998,customer_code:'QA-DELETED',customer_name:'Deleted customer',mobile_number:'9876510998',assigned_to:4,status:'Deleted'});
r=await request('/customers/directory');assert(!r.data.rows.some(x=>x.id===998));checks++;
const scoped=require(path.join(root,'utils/managerScope')).facade(db,2);
const model=require(path.join(root,'models/leadModel'));
const workspace=require(path.join(root,'services/customerWorkspace'));
await assert.rejects(()=>workspace.accessibleCustomer(db,999,{id:2,role_id:2}),e=>e.status===404);checks++;
for(const [id,source,assigned,deleted] of [[101,'Facebook',null,0],[102,'Instagram',4,0],[103,'Meta Ads',4,0],[104,'Referral',3,0],[105,'Referral',4,0],[106,'Facebook',4,1],[107,'Other',2,0]]){
 await seed('leads',{id,lead_code:'QA-'+id,customer_name:'QA Lead '+id,mobile_number:'9876520'+String(id),lead_source:source,assigned_to:assigned,is_deleted:deleted,status:'New Lead',created_by:1,next_follow_up_date:'2026-12-11'});
}
for(const id of [101,102,103,104,107])assert.equal(await model.isLeadAccessibleByUser(id,2,2,scoped),true);checks++;
for(const id of [105,106])assert.equal(await model.isLeadAccessibleByUser(id,2,2,scoped),false);checks++;
assert.equal(await model.isLeadAccessibleByUser(101,3,3,db),false);checks++;
const list=await model.getLeads({},2,2,scoped);assert.deepEqual(list.data.map(x=>x.id).sort(),[101,102,103,104,107].sort());checks++;
const meta=await model.getLeads({lead_source:'Meta Ads'},2,2,scoped);assert.deepEqual(meta.data.map(x=>x.id).sort(),[101,102,103].sort());checks++;
const daily=await model.getDateWiseFollowups({filter:'today',date:'2026-12-11'},2,2,scoped);assert.deepEqual(daily.data.map(x=>x.id).sort(),[101,102,103,104,107].sort());checks++;
const followups=await model.getTeamFollowupsList(2,scoped);assert.deepEqual(followups.map(x=>x.id).sort(),[101,102,103,104,107].sort());checks++;
// Guard and real assignment route: no reason, foreign owner's Meta lead can be reassigned into the manager's team.
await require(path.join(root,'services/field/workflow')).ensure(db);await require(path.join(root,'models/surveyModel')).ensureSurveyTable(db);
app.use('/api/leads',require(path.join(root,'routes/leadRoutes')));
r=await request('/leads/102/assign',{assigned_to:3});assert.equal(r.status,200,JSON.stringify(r));checks++;
const [[assigned]]=await db.query('SELECT assigned_to FROM leads WHERE id=102');assert.equal(assigned.assigned_to,3);checks++;
r=await request('/leads/105/assign',{assigned_to:3});assert.equal(r.status,404);checks++;
const report=require(path.join(root,'services/reportBuilder'));
for(const role_id of [1,2]){const result=await report.run(scoped,{id:role_id,role_id},{dataset:'customers',columns:['id','customer_name']},true);assert.equal(result.totalRecords,4);checks++;}
const overview=require(path.join(root,'models/dashboardModel'));
const a=await overview.getAdminOverview(db),m=await overview.getAdminOverview(scoped);assert.equal(a.operations.customers,4);assert.equal(m.operations.customers,4);checks++;
const privacy=require(path.join(root,'utils/customerPrivacy'));
const privateData={aadhaar_number:'123456789012',loans:[{bank_account_number:'123456',bank_ifsc:'TEST0001',bank_name:'QA'}],documents:[{document_type:'Aadhaar',file_url:'/private/aadhaar.pdf'}]};privacy.mask(privateData);assert.equal(privateData.aadhaar_number,null);assert.equal(privateData.loans[0].bank_account_number,null);assert.equal(privateData.loans[0].bank_name,'QA');assert.equal(privateData.documents[0].file_url,null);checks++;
const lifecycle=require(path.join(root,'services/leadLifecycle'));await lifecycle.accessible(scoped,103,{id:2,role_id:2},false);await assert.rejects(()=>lifecycle.accessible(scoped,105,{id:2,role_id:2},false),e=>e.status===404);checks++;
const workflow=require(path.join(root,'services/salesWorkflow'));assert((await workflow.scopedLead(scoped,101,{id:2,role_id:2})).id===101);assert.equal(await workflow.scopedLead(scoped,105,{id:2,role_id:2}),null);checks++;
const exportResponse=await fetch(`http://127.0.0.1:${server.address().port}/api/customers/999/export?format=csv`,{headers:{Authorization:'Bearer '+token()}});assert.equal(exportResponse.status,200,await exportResponse.clone().text());assert.match(await exportResponse.text(),/Other team/);checks++;
console.log(JSON.stringify({passed:checks,isolated:true,live_business_writes:0}));
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.end();if(admin){await admin.query(`DROP DATABASE IF EXISTS \`${scratch}\``);await admin.end()}process.exit(process.exitCode||0)});
