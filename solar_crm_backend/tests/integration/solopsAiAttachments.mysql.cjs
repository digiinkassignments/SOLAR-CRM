'use strict';
// Isolated local HTTP/file/DB checks. Request identities are fixture-injected;
// production session/subscription middleware is tested by the coordinated suite.
const assert=require('node:assert/strict'),mysql=require('../../node_modules/mysql2/promise'),express=require('../../node_modules/express'),fs=require('node:fs/promises'),path=require('node:path');
const name='qa_solops_ai_attachments_'+Date.now(),tenant=800000000+Math.floor(Math.random()*10000000);let admin,db,server,checks=0;
const ok=v=>{assert(v);checks++;};
(async()=>{
 admin=await mysql.createConnection({host:'127.0.0.1',port:3317,user:'root'});await admin.query('CREATE DATABASE `'+name+'`');db=mysql.createPool({host:'127.0.0.1',port:3317,user:'root',database:name,connectionLimit:5});
 for(const table of ['customers','projects'])await db.query('CREATE TABLE '+table+'(id INT PRIMARY KEY,is_deleted TINYINT DEFAULT 0,status VARCHAR(20) DEFAULT '+String.fromCharCode(39)+'Active'+String.fromCharCode(39)+')');for(const table of ['solar_loans','subsidy_applications'])await db.query('CREATE TABLE '+table+'(id INT PRIMARY KEY)');
 await db.query('CREATE TABLE leads(id INT PRIMARY KEY,assigned_to INT,is_deleted TINYINT DEFAULT 0,lead_source VARCHAR(30))');await db.query("INSERT INTO leads VALUES(1,2,0,'Manual'),(2,999,0,'Manual')");await db.query('CREATE TABLE users(id INT PRIMARY KEY,manager_id INT,role_id INT,status VARCHAR(20),is_deleted TINYINT DEFAULT 0)');
 await db.query('CREATE TABLE roles(id INT PRIMARY KEY,role_name VARCHAR(60))');for(const [id,role_name] of [[1,'Super Admin'],[2,'Manager'],[3,'Sales'],[4,'Engineer'],[5,'Finance'],[6,'Application Manager']]){await db.query('INSERT INTO roles VALUES(?,?)',[id,role_name]);await db.query('INSERT INTO users(id,role_id,status) VALUES(?,?,?)',[id,id,'Active']);}
 await db.query('ALTER TABLE solar_loans ADD lead_id INT,ADD customer_id INT');
 for(const column of ['project_number','project_uuid','customer_name','customer_phone','customer_address','city','state','system_capacity_kw','panel_count','inverter_kw','stage','installation_start_date','installation_end_date'])await db.query('ALTER TABLE projects ADD `'+column+'` VARCHAR(100)');await db.query('ALTER TABLE projects ADD lead_id INT,ADD assigned_to INT');await db.query('CREATE TABLE crm_field_tasks(id INT PRIMARY KEY,resource_type VARCHAR(10),resource_id INT,assigned_to INT,status VARCHAR(20))');
 for(const table of ['customers','projects','solar_loans','subsidy_applications'])await db.query('INSERT INTO '+table+'(id) VALUES(1)');await require('../../services/solopsAi/attachmentSchema').ensure(db);await require('../../services/solopsAi/store').ensure(db);await db.query('INSERT INTO solops_ai_settings(id,config_json) VALUES(1,?)',[JSON.stringify({actions:true,read_only:false})]);
 await db.query('UPDATE solar_loans SET lead_id=1 WHERE id=1');await db.query('INSERT INTO solar_loans(id,lead_id) VALUES(2,2)');await db.query('UPDATE projects SET lead_id=1,assigned_to=4 WHERE id=1');await db.query('INSERT INTO projects(id,lead_id,assigned_to) VALUES(2,2,999)');
 const app=express();app.use((req,res,next)=>{req.db=db;req.clientInfo={id:tenant};const role=Number(req.headers['x-test-role']||1);req.user={id:role,role_id:role,role_name:req.headers['x-test-name']||({1:'Super Admin',2:'Manager',3:'Sales',4:'Engineer',5:'Finance',6:'Application Manager'}[role]),client_id:Number(req.headers['x-test-tenant']||tenant)};next();});app.use('/evidence',require('../../routes/solopsAiAttachments'));
 server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});const origin='http://127.0.0.1:'+server.address().port;
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
 async function upload(target,buffer=png,headers={},category='document'){const form=new FormData();form.append('file',new Blob([buffer]),'synthetic.png');form.append('category',category);const response=await fetch(origin+'/evidence/'+target,{method:'POST',body:form,headers});return {status:response.status,data:await response.json()};}
 let first,projectFile;for(const type of ['customer','project','loan','subsidy']){const r=await upload(type+'/1');ok(r.status===201&&r.data.data.id);if(type==='customer')first=r.data.data.id;if(type==='project')projectFile=r.data.data.id;}
 const duplicate=await upload('customer/1');ok(duplicate.status===200&&duplicate.data.data.duplicate===true);
 const list=await fetch(origin+'/evidence/customer/1');const data=await list.json();ok(data.data.length===1&&!JSON.stringify(data).includes('stored_name'));
 const download=await fetch(origin+'/evidence/customer/1/'+first);ok(download.status===200&&download.headers.get('cache-control').includes('no-store'));ok(Buffer.from(await download.arrayBuffer()).equals(png));
 ok((await fetch(origin+'/evidence/project/1/'+first)).status===404);
 ok((await upload('customer/1',Buffer.from('not a photo'))).status===400);
 ok((await upload('customer/1',png,{'x-test-role':'3'})).status===403);
 ok((await upload('subsidy/1',png,{'x-test-role':'2','x-test-name':'Manager'})).status===403);
 ok((await upload('customer/1',png,{'x-test-tenant':String(tenant+1)})).status===403);
 ok((await upload('unknown/1')).status===404);ok((await upload('customer/999')).status===404);
 ok((await upload('project/1',Buffer.concat([png,Buffer.from('synthetic engineer own evidence')]),{'x-test-role':'4'})).status===201);ok((await upload('project/2',png,{'x-test-role':'4'})).status===404);
 ok((await fetch(origin+'/evidence/project/1/'+projectFile,{headers:{'x-test-role':'4'}})).status===404);ok((await (await fetch(origin+'/evidence/project/1',{headers:{'x-test-role':'4'}})).json()).data.length===1);ok((await upload('project/1',png,{'x-test-role':'4'})).status===409);
 ok((await upload('project/1',png,{'x-test-role':'2'})).status===200);ok((await upload('project/2',png,{'x-test-role':'2'})).status===404);
 ok((await upload('loan/1',png,{'x-test-role':'2'})).status===200);ok((await upload('loan/2',png,{'x-test-role':'2'})).status===404);
 ok((await upload('loan/1',png,{'x-test-role':'6','x-test-name':'Application Manager'})).status===200);ok((await upload('subsidy/1',png,{'x-test-role':'6','x-test-name':'Application Manager'})).status===200);
 await db.query("UPDATE users SET status='Inactive' WHERE id=6");ok((await upload('loan/1',png,{'x-test-role':'6','x-test-name':'Application Manager'})).status===401);await db.query("UPDATE users SET status='Active' WHERE id=6");ok((await upload('loan/1',png,{'x-test-role':'6','x-test-name':'Finance'})).status===401);
 await db.query("UPDATE customers SET status='Deleted' WHERE id=1");ok((await fetch(origin+'/evidence/customer/1/'+first)).status===404);
 const results=await Promise.all([upload('loan/1',Buffer.from('%PDF-1.4 synthetic QA')),upload('loan/1',Buffer.from('%PDF-1.4 synthetic QA'))]);ok(results.filter(r=>r.status===201).length===1&&results.filter(r=>r.data.data?.duplicate).length===1);
 ok((await upload('project/1',Buffer.from('%PDF-1.4 synthetic QA'),{},'installation_photo')).status===400);
 const directory=path.resolve(__dirname,'../../private/ai-record-evidence',String(tenant)),before=(await fs.readdir(directory)).sort(),lease=db.getConnection.bind(db);db.getConnection=async()=>{const c=await lease(),query=c.query.bind(c);c.query=async(...args)=>{if(String(args[0]).startsWith('INSERT INTO solops_ai_attachments'))throw Error('Synthetic metadata insert rejection');return query(...args);};const release=c.release.bind(c);c.release=()=>{c.query=query;c.release=release;release();};return c;};
 ok((await upload('loan/1',Buffer.from('%PDF-1.4 synthetic insert rejection'))).status===503);db.getConnection=lease;ok(JSON.stringify((await fs.readdir(directory)).sort())===JSON.stringify(before));
 await db.query('UPDATE solops_ai_settings SET config_json=? WHERE id=1',[JSON.stringify({actions:true,read_only:true})]);ok((await upload('loan/1')).status===403);
 console.log(JSON.stringify({suite:'solops-ai-private-attachments',checks,passed:true,identity:'fixture injected; not a session acceptance test'}));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(server)await new Promise(r=>server.close(r));if(db)await db.end();if(admin){await admin.query('DROP DATABASE IF EXISTS `'+name+'`');await admin.end();}await fs.rm(path.resolve(__dirname,'../../private/ai-record-evidence',String(tenant)),{recursive:true,force:true});});

