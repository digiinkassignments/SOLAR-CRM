const assert=require('node:assert/strict'),path=require('node:path');
if(process.env.RUN_MANAGER_CUSTOMERS_MYSQL_QA!=='1'){console.log('Set RUN_MANAGER_CUSTOMERS_MYSQL_QA=1 to run disposable-schema QA.');process.exit(0)}
const root=process.argv[2]||path.resolve(__dirname,'../..');require(path.join(root,'node_modules/dotenv')).config({path:process.env.QA_ENV_PATH||path.join(root,'.env'),quiet:true});
const mysql=require(path.join(root,'node_modules/mysql2/promise'));
const scratch='qa_manager_customers_'+Date.now();let admin,db,server;let checks=0;
(async()=>{
const config={host:process.env.DB_HOST,user:process.env.DB_USER,password:process.env.DB_PASSWORD};
admin=await mysql.createConnection(config);assert.match(scratch,/^qa_manager_customers_\d+$/);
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
await seed('customers',{id:998,customer_code:'QA-UNASSIGNED',customer_name:'Unassigned customer',mobile_number:'9876510998',assigned_to:null,status:'Active'});
for(const suffix of ['', '?scope=all', '?scope=team']) {r=await request('/customers/directory'+suffix);assert.equal(r.status,200);assert.equal(r.data.rows.length,5,JSON.stringify(r));checks++;}
for(const id of [998,999]) {r=await request('/customers/'+id);assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.data.id,id);checks++;r=await request('/customers/'+id+'/collections');assert.equal(r.status,200,JSON.stringify(r));checks++;}
r=await request('/customers/directory',undefined,token(4,3));assert.equal(r.status,200);assert.deepEqual(r.data.rows.map(x=>x.id),[999]);checks++;
r=await request('/customers/998',undefined,token(4,3));assert.equal(r.status,404);checks++;
await seed('leads',{id:997,lead_code:'QA-CONVERTED',customer_name:'Converted lead',assigned_to:4,is_deleted:0});
await seed('customers',{id:997,lead_id:997,customer_code:'QA-CONVERTED',customer_name:'Converted customer',mobile_number:'9876510997',assigned_to:4,status:'Active'});
r=await request('/customers/directory');assert.equal(r.data.rows.length,6);assert(r.data.rows.some(c=>c.id===997));checks++;
r=await request('/customers/997');assert.equal(r.status,200);assert.equal(r.data.id,997);checks++;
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
console.log(JSON.stringify({passed:checks,isolated:true,live_business_writes:0}));
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.end();if(admin){await admin.query(`DROP DATABASE IF EXISTS \`${scratch}\``);await admin.end()}process.exit(process.exitCode||0)});


