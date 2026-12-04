const assert=require('node:assert/strict'),path=require('node:path');
if(process.env.RUN_CRM_ASSISTANT_MYSQL_QA!=='1'){console.log('Set RUN_CRM_ASSISTANT_MYSQL_QA=1 to run disposable-schema QA.');process.exit(0)}
const root=process.argv[2]||path.resolve(__dirname,'../..');require(path.join(root,'node_modules/dotenv')).config({path:process.env.QA_ENV_PATH||path.join(root,'.env'),quiet:true});
const mysql=require(path.join(root,'node_modules/mysql2/promise'));
const scratch='qa_crm_assistant_'+Date.now();let admin,db,server;let checks=0;
(async()=>{
const config={host:process.env.DB_HOST,user:process.env.DB_USER,password:process.env.DB_PASSWORD};
admin=await mysql.createConnection(config);assert.match(scratch,/^qa_crm_assistant_\d+$/);
await admin.query(`CREATE DATABASE \`${scratch}\``);db=mysql.createPool({...config,database:scratch,connectionLimit:5});
const [tables]=await admin.query("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA='db_client_001' AND TABLE_TYPE='BASE TABLE'");
for(const row of tables){const t=row.TABLE_NAME;assert.match(t,/^\w+$/);await admin.query(`CREATE TABLE \`${scratch}\`.\`${t}\` LIKE db_client_001.\`${t}\``)}
async function seed(table,input){const [cols]=await db.query(`SHOW COLUMNS FROM \`${table}\``);const d={...input};for(const c of cols)if(c.Null==='NO'&&c.Default===null&&!c.Extra.includes('auto_increment')&&!(c.Field in d))d[c.Field]=c.Type.startsWith('enum(')?c.Type.match(/'([^']+)'/)[1]:/date|timestamp/.test(c.Type)?'2026-12-01':/int|decimal|float|double/.test(c.Type)?0:/json/.test(c.Type)?'{}':`qa-${input.id}-${c.Field}`.slice(0,Number(c.Type.match(/\((\d+)\)/)?.[1]||80));await db.query(`INSERT INTO \`${table}\` SET ?`,[d])}
for(const [id,role_name] of [[1,'Super Admin'],[2,'Manager'],[3,'Sales']])await seed('roles',{id,role_name,is_system:1,status:'Active'});
for(const [id,role_id,manager_id]of [[1,1,null],[2,2,null],[3,3,2],[4,3,null]])await seed('users',{id,role_id,manager_id,status:'Active',is_deleted:0,email:`qa${id}@example.invalid`,full_name:'QA '+id});

const store=require(path.join(root,'services/crmAssistantStore')),tools=require(path.join(root,'services/crmAssistantTools'));
await store.ensure(db);let mails=0;require(path.join(root,'services/followupMail')).safeEnqueue=async()=>{mails++};require(path.join(root,'services/leadActivityEvents')).drain=async()=>{};
for(const[id,assigned_to,created_by]of [[101,3,1],[102,4,1],[103,2,1],[104,4,3]])await seed('leads',{id,lead_code:'LD'+id,customer_name:'QA Lead '+id,mobile_number:'9876500'+String(id),status:'New Lead',assigned_to,created_by,is_deleted:0,updated_at:'2026-12-01 10:00:00'});
const express=require(path.join(root,'node_modules/express')),jwt=require(path.join(root,'node_modules/jsonwebtoken'));process.env.JWT_SECRET='isolated-assistant-secret';process.env.INTEGRATION_ENCRYPTION_KEY='ab'.repeat(32);
const app=express();app.use(express.json());app.use((req,res,next)=>{req.db=db;req.clientInfo={id:42};req.sessionValidated=true;next()});app.use('/api/assistant',require(path.join(root,'routes/assistantRoutes')));
server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s))});const token=(id=2,role_id=2,client_id=42)=>jwt.sign({id,role_id,client_id},process.env.JWT_SECRET,{expiresIn:'5m'});
const originalFetch=global.fetch;global.fetch=async(url,opts)=>String(url).startsWith('https://generativelanguage.googleapis.com/')?{ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({intent:'refuse'})}]}}]})}:originalFetch(url,opts);
async function request(url,body,who=token(),method){const r=await originalFetch('http://127.0.0.1:'+server.address().port+'/api/assistant'+url,{method:method||(body?'POST':'GET'),headers:{Authorization:'Bearer '+who,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});return{status:r.status,...await r.json()}}
let r=await request('/settings');assert.equal(r.status,200);assert(!JSON.stringify(r).includes(process.env.GEMINI_API_KEY));checks++;
r=await request('/settings',{model:'gemini-2.5-flash'},token(), 'PUT');assert.equal(r.status,403);checks++;
r=await request('/settings',undefined,token(2,2,43));assert.equal(r.status,403);checks++;
r=await request('/chat',{message:'write hello world in C++'});assert.equal(r.status,200,JSON.stringify(r));assert.match(r.data.text,/CRM records/);checks++;
r=await request('/lookup',{lead_query:'QA Lead',employee_query:''});assert.deepEqual(r.data.leads.map(x=>x.id).sort(),[101,103]);assert.deepEqual(r.data.employees.map(x=>x.id),[3]);checks++;
r=await request('/lookup',{lead_query:'QA Lead'},token(3,3));assert.deepEqual(r.data.leads.map(x=>x.id).sort(),[101,104]);checks++;
r=await request('/preview',{type:'assign',lead_id:102,employee_id:3});assert.equal(r.status,404);checks++;
r=await request('/preview',{type:'assign',lead_id:103,employee_id:4});assert.equal(r.status,403);checks++;
r=await request('/preview',{type:'assign',lead_id:101,employee_id:3},token(3,3));assert.equal(r.status,403);checks++;
r=await request('/preview',{type:'assign',lead_id:103,employee_id:3});assert.equal(r.status,200,JSON.stringify(r));const assign=r.data.id;checks++;
const before=await db.query('SELECT assigned_to FROM leads WHERE id=103');assert.equal(before[0][0].assigned_to,2);checks++;
r=await request('/confirm',{id:assign},token(1,1));assert.equal(r.status,404);checks++;
const results=await Promise.all([request('/confirm',{id:assign}),request('/confirm',{id:assign})]);assert(results.every(x=>x.status===200),JSON.stringify(results));const [[logs]]=await db.query('SELECT COUNT(*) count FROM lead_assignments WHERE lead_id=103');assert.equal(logs.count,1);checks++;
r=await request('/preview',{type:'followup',lead_id:101,date:'2099-01-01',time:'10:30',next_action:'Call QA',note:'QA only'});assert.equal(r.status,200,JSON.stringify(r));const follow=r.data.id;r=await request('/confirm',{id:follow});assert.equal(r.status,200,JSON.stringify(r));r=await request('/confirm',{id:follow});assert.equal(r.status,200);const [[followcount]]=await db.query('SELECT COUNT(*) count FROM lead_followups WHERE lead_id=101');assert.equal(followcount.count,1);assert.equal(mails,1);checks++;
r=await request('/preview',{type:'followup',lead_id:101,date:'2099-01-02',time:'11:00',next_action:'Stale test'});assert.equal(r.status,200,JSON.stringify(r));await db.query("UPDATE leads SET next_action='changed elsewhere' WHERE id=101");r=await request('/confirm',{id:r.data.id});assert.equal(r.status,409);checks++;
r=await request('/report',{basis:'receipts',from:'2026-12-01',to:'2026-12-31'},token(3,3));assert.equal(r.status,403);checks++;
await seed('customers',{id:101,customer_code:'QAC101',customer_name:'QA Own',assigned_to:3,status:'Active'});await seed('customers',{id:102,customer_code:'QAC102',customer_name:'QA Other',assigned_to:4,status:'Active'});
for(const[id,customer_id,gross_total]of [[101,101,1000],[102,102,5000]])await seed('invoices',{id,customer_id,invoice_number:'QA-INV-'+id,public_token:'qa-token-'+id,gross_total,status:'Issued',invoice_date:'2026-12-01'});
r=await request('/report',{basis:'invoiced',from:'2026-12-01',to:'2026-12-31'});assert.equal(r.status,200,JSON.stringify(r));assert.equal(Number(r.data.amount),1000);checks++;
r=await request('/report',{basis:'invoiced',from:'2026-12-01',to:'2026-12-31'},token(1,1));assert.equal(r.status,200,JSON.stringify(r));assert.equal(Number(r.data.amount),6000);checks++;
await seed('invoice_payments',{id:101,invoice_id:101,amount:400,payment_date:'2026-12-02'});await seed('invoice_payments',{id:102,invoice_id:102,amount:900,payment_date:'2026-12-02'});
const receipt=await tools.sales(db,{id:2,role_id:2},'receipts','2026-12-01','2026-12-31');assert.equal(Number(receipt.amount),400);checks++;
for(const[id,customer_id,total_amount]of [[101,101,2000],[102,102,8000]])await seed('quotations',{id,customer_id,quotation_number:'QA-Q-'+id,public_token:'qa-q-token-'+id,total_amount,status:'Accepted',created_at:'2026-12-01 10:00:00'});
assert.equal(Number((await tools.sales(db,{id:2,role_id:2},'accepted_quotations','2026-12-01','2026-12-31')).amount),2000);checks++;
assert.equal(Number((await tools.sales(db,{id:1,role_id:1},'accepted_quotations','2026-12-01','2026-12-31')).amount),10000);checks++;
const pending=await tools.followups(db,{id:2,role_id:2},'2099-01-01','2099-01-01');assert.equal(pending.total,1);checks++;
const req={db,user:{id:2,role_id:2},clientInfo:{id:42}};const expired=await tools.preview(req,{type:'followup',lead_id:101,date:'2099-01-03',time:'10:00',next_action:'Expiry'});await db.query('UPDATE crm_ai_actions SET expires_ms=0 WHERE id=?',[expired.id]);await assert.rejects(tools.confirm(req,expired.id),{status:409});checks++;
await db.query('UPDATE users SET manager_id=NULL WHERE id=3');await assert.rejects(tools.preview(req,{type:'followup',lead_id:101,date:'2099-01-04',time:'10:00',next_action:'Access removed'}),{status:404});checks++;
// Restore team access for expanded assistant/legacy workflow regression checks.
await db.query('UPDATE users SET manager_id=2 WHERE id=3');
const read=require(path.join(root,'services/crmAssistantRead'));
let rows=await read.query(req,{module:'leads',operation:'list'});assert(rows.rows.every(x=>[101,103].includes(x.id)));checks++;
rows=await read.query(req,{module:'customers',operation:'count',from:'2026-12-01',to:'2026-12-31'});assert.equal(rows.total,1);checks++;
rows=await read.query(req,{module:'leads',operation:'breakdown',group_by:'status',from:'2026-12-01',to:'2026-12-31',chart:'pie'});assert.equal(rows.rows.reduce((n,x)=>n+Number(x.value),0),2);checks++;
await assert.rejects(read.query(req,{module:'customers',operation:'breakdown',group_by:'status; DROP TABLE leads'}),{status:400});checks++;
const perf=await read.performance(req,{employee_query:'QA 3',from:'2026-12-01',to:'2026-12-31',group_by:'month'});assert.equal(Number(perf.financial.invoiced.amount),1000);assert.equal(Number(perf.financial.receipts.amount),400);checks++;
const detail=await read.detail(req,'LD101');assert.equal(detail.lead_id,101);checks++;
let action=await tools.preview(req,{type:'status',lead_id:101,status:'Contacted'});let [[unchanged]]=await db.query('SELECT status FROM leads WHERE id=101');assert.equal(unchanged.status,'New Lead');checks++;
let outcome=await tools.confirm(req,action.id);assert.match(outcome.text,/Contacted/);await tools.confirm(req,action.id);const [[statusCount]]=await db.query("SELECT COUNT(*) n FROM lead_activity_logs WHERE lead_id=101 AND new_value='Contacted'");assert.equal(Number(statusCount.n),1);checks++;
await assert.rejects(tools.preview(req,{type:'status',lead_id:101,status:'Won'}),{status:409});checks++;
await assert.rejects(tools.preview(req,{type:'status',lead_id:101,status:'On Hold'}),{status:400});checks++;
action=await tools.preview(req,{type:'remark',lead_id:101,note:'QA internal note'});await tools.confirm(req,action.id);const [[remark]]=await db.query("SELECT COUNT(*) n FROM lead_activity_logs WHERE lead_id=101 AND action_type='Manual Remark' AND remark='QA internal note'");assert.equal(Number(remark.n),1);checks++;
// Ordinary status endpoint calls the same helper and still writes its standard history.
app.patch('/api/assistant/legacy-status/:id',require(path.join(root,'services/leadStatusActions')).handler('status'));
r=await request('/legacy-status/101',{status:'Qualified'},token(),'PATCH');assert.equal(r.status,200,JSON.stringify(r));checks++;
const [[legacy]]=await db.query('SELECT status FROM leads WHERE id=101');assert.equal(legacy.status,'Qualified');checks++;
for(const module of ['projects','quotations','invoices','surveys','loans','subsidies','stock']){const found=await read.query(req,{module,operation:'list'});assert(['records','text'].includes(found.kind),module);checks++;}
await assert.rejects(tools.preview(req,{type:'status',lead_id:102,status:'Contacted'}),{status:404});checks++;
let guarded=await tools.preview(req,{type:'status',lead_id:101,status:'Contacted'});await db.query("INSERT INTO lead_activity_logs(lead_id,action_type,remark,performed_by,is_deleted) VALUES (101,'Manual Remark','Already signed with another vendor',2,0)");await assert.rejects(tools.confirm(req,guarded.id),{status:409});const [[rollback]]=await db.query('SELECT status FROM leads WHERE id=101');assert.equal(rollback.status,'Qualified');checks++;
const hold=await tools.preview(req,{type:'status',lead_id:101,status:'On Hold',date:'2099-02-01',time:'11:15',note:'QA revisit'});await tools.confirm(req,hold.id);const [[held]]=await db.query("SELECT status,DATE_FORMAT(next_follow_up_date,'%Y-%m-%d') date,next_follow_up_time FROM leads WHERE id=101");assert.equal(held.status,'On Hold');assert.equal(held.date,'2099-02-01');checks++;

const newFields={type:'create_lead',customer_name:'QA Assistant New',mobile_number:'+91 98765 99901',email:'qa-new@example.invalid',city:'QA City',employee_id:3,date:'2099-03-01',time:'12:30',next_action:'First call'};
const [[beforeCreate]]=await db.query('SELECT COUNT(*) n FROM leads');
const createOne=await tools.preview(req,newFields),createOther=await tools.preview(req,newFields);
const [[afterPreview]]=await db.query('SELECT COUNT(*) n FROM leads');assert.equal(beforeCreate.n,afterPreview.n);checks++;
await assert.rejects(tools.confirm({...req,user:{id:1,role_id:1}},createOne.id),{status:404});checks++;
const mailsBefore=mails,created=await Promise.all([tools.confirm(req,createOne.id),tools.confirm(req,createOne.id)]);assert.equal(created[0].lead_id,created[1].lead_id);assert.equal(mails,mailsBefore+1);checks++;
const [[createdRow]]=await db.query('SELECT * FROM leads WHERE id=?',[created[0].lead_id]);assert.equal(createdRow.customer_name,newFields.customer_name);assert.equal(createdRow.mobile_number,'9876599901');assert.equal(createdRow.email,'qa-new@example.invalid');assert.equal(createdRow.assigned_to,3);assert.equal(createdRow.created_by,2);assert.equal(createdRow.status,'New Lead');assert.match(createdRow.lead_code,/^LD\d{6}$/);checks++;
const [[createdHistory]]=await db.query("SELECT COUNT(*) n FROM lead_activity_logs WHERE lead_id=? AND action_type='Lead Created'",[createdRow.id]);assert.equal(Number(createdHistory.n),1);checks++;
await assert.rejects(tools.confirm(req,createOther.id),{status:409});checks++;
await assert.rejects(tools.preview(req,newFields),{status:409});checks++;
await assert.rejects(tools.preview(req,{...newFields,mobile_number:'696969696969'}),{status:400});checks++;
await assert.rejects(tools.preview(req,{...newFields,mobile_number:'9876599902',employee_id:4}),{status:403});checks++;
const saleReq={...req,user:{id:3,role_id:3}},salePreview=await tools.preview(saleReq,{...newFields,mobile_number:'9876599903',employee_id:4});const saleCreated=await tools.confirm(saleReq,salePreview.id);const [[saleRow]]=await db.query('SELECT assigned_to,created_by FROM leads WHERE id=?',[saleCreated.lead_id]);assert.equal(saleRow.assigned_to,3);assert.equal(saleRow.created_by,3);checks++;
const scopePreview=await tools.preview(req,{...newFields,mobile_number:'9876599904'});await db.query('UPDATE users SET manager_id=NULL WHERE id=3');await assert.rejects(tools.confirm(req,scopePreview.id),{status:403});await db.query('UPDATE users SET manager_id=2 WHERE id=3');checks++;

const rollbackPreview=await tools.preview(req,{...newFields,mobile_number:'9876599905'}),eventService=require(path.join(root,'services/leadActivityEvents')),savedEnqueue=eventService.enqueue;eventService.enqueue=async()=>{throw Error('QA forced event failure')};await assert.rejects(tools.confirm(req,rollbackPreview.id),/QA forced event failure/);eventService.enqueue=savedEnqueue;const [[noPartial]]=await db.query("SELECT COUNT(*) n FROM leads WHERE mobile_number='9876599905'");assert.equal(Number(noPartial.n),0);const [[unconfirmed]]=await db.query('SELECT completed_at FROM crm_ai_actions WHERE id=?',[rollbackPreview.id]);assert.equal(unconfirmed.completed_at,null);await tools.confirm(req,rollbackPreview.id);checks++;
const directService=require(path.join(root,'services/crmAssistantCreate'));
const directFields={...newFields,mobile_number:'9876599911',request_id:require('crypto').randomUUID()};
const direct=await Promise.all([directService.create(req,directFields),directService.create(req,directFields)]);
assert.equal(direct[0].lead_id,direct[1].lead_id);assert.equal(direct[0].kind,'done');assert.match(direct[0].text,/Lead added/);checks++;
const retry=await directService.create(req,directFields);assert.equal(retry.lead_id,direct[0].lead_id);checks++;
await assert.rejects(directService.create(req,{...directFields,request_id:require('crypto').randomUUID()}),{status:409});checks++;
await assert.rejects(directService.create(req,{...directFields,request_id:'invalid'}),{status:400});checks++;
const lifecycle=require(path.join(root,'services/leadLifecycle'));
async function life(kind,id,user=req.user){let status=200,payload;await lifecycle.action(kind)({...req,user,params:{id}},{status(n){status=n;return this},json(v){payload=v;return this}});return {status,...payload}}
await require(path.join(root,'services/followupMail')).ensure(db);
await db.query("INSERT INTO crm_followup_mail_jobs(id,dedupe_key,lead_id,user_id,email,payload,available_ms) VALUES (UUID(),?, ?,3,'qa@example.invalid','{}',0)",['qa-delete-mail',direct[0].lead_id]);
let deletion=await life('deleteCheck',direct[0].lead_id);assert.equal(deletion.status,200);assert.equal(deletion.data.can_delete,true);assert.equal(deletion.data.counts.crm_followup_mail_jobs,1);checks++;
const removed=await life('delete',direct[0].lead_id);assert.equal(removed.status,200);const [[deletedLead]]=await db.query('SELECT COUNT(*) n FROM leads WHERE id=?',[direct[0].lead_id]);assert.equal(Number(deletedLead.n),0);const [[deletedJobs]]=await db.query('SELECT COUNT(*) n FROM crm_followup_mail_jobs WHERE lead_id=?',[direct[0].lead_id]);assert.equal(Number(deletedJobs.n),0);checks++;
await db.query('CREATE TABLE qa_linked_business(id INT PRIMARY KEY AUTO_INCREMENT,lead_id INT NOT NULL)');await db.query('INSERT INTO qa_linked_business(lead_id) VALUES (?)',[saleCreated.lead_id]);
deletion=await life('deleteCheck',saleCreated.lead_id,{id:1,role_id:1});assert.equal(deletion.data.can_delete,false);assert(deletion.data.blockers.some(b=>b.table==='qa_linked_business'));checks++;
assert.equal((await life('delete',saleCreated.lead_id,{id:1,role_id:1})).status,409);const [[keptLead]]=await db.query('SELECT COUNT(*) n FROM leads WHERE id=?',[saleCreated.lead_id]);assert.equal(Number(keptLead.n),1);checks++;
assert.equal((await life('deleteCheck',102)).status,404);assert.equal((await life('deleteCheck',101,{id:3,role_id:3})).status,403);checks++;
console.log(JSON.stringify({passed:checks,isolated:true,live_business_writes:0,external_messages_sent:0}));
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.end();if(admin){await admin.query(`DROP DATABASE IF EXISTS \`${scratch}\``);await admin.end()}process.exit(process.exitCode||0)});
