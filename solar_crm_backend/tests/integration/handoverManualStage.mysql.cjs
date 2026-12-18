'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const mysql=require('../../node_modules/mysql2/promise');
const name='qa_handover_manual_'+Date.now();let admin,db,checks=0;
const ok=(v,m)=>{assert(v,m);checks++;};
(async()=>{
 const cfg={host:'127.0.0.1',port:3317,user:'root',password:''};
 admin=await mysql.createConnection(cfg);await admin.query('CREATE DATABASE `'+name+'`');
 db=mysql.createPool({...cfg,database:name,connectionLimit:8});
 const c=await db.getConnection();try{await c.query('SET FOREIGN_KEY_CHECKS=0');
 const ddl=fs.readFileSync(path.resolve(__dirname,'../../Database/solar_crm_master_template.sql'),'utf8').match(/CREATE TABLE[^;]+;/gi)||[];
 for(const sql of ddl)await c.query(sql.replaceAll('utf8mb4_0900_ai_ci','utf8mb4_unicode_ci'));
 }finally{c.release();}
 require.cache[require.resolve('../../config/db')]={exports:{db}};
 async function seed(table,input){const [cols]=await db.query('SHOW COLUMNS FROM `'+table+'`');const data=Object.fromEntries(Object.entries(input).filter(([k])=>cols.some(col=>col.Field===k)));
 for(const col of cols)if(col.Null==='NO'&&col.Default===null&&!/auto_increment|GENERATED/i.test(col.Extra)&&!(col.Field in data))data[col.Field]=col.Type.startsWith('enum(')?col.Type.match(/'([^']+)'/)[1]:/date|timestamp/.test(col.Type)?'2026-12-17':/int|decimal|float|double/.test(col.Type)?0:/json/.test(col.Type)?'{}':'QA-'+col.Field;
 await db.query('INSERT INTO `'+table+'` SET ?',[data]);}
 const model=require('../../models/projectModel'),sync=require('../../services/subsidySync');await model.ensureProjectTables(db);await sync.prepare(db);
 await seed('roles',{id:1,role_name:'Super Admin'});await seed('users',{id:1,role_id:1,full_name:'QA Admin',email:'qa@example.invalid',status:'Active',is_deleted:0});
 for(const id of [1,2,3])await seed('projects',{id,project_number:'QA-H-'+id,customer_name:'QA Customer',customer_phone:'9876500200',stage:'Handover',total_cost:1000,amount_received:1000,subsidy_applicable:id===3?0:1,is_deleted:0});
 const handover=require('../../controllers/handoverController');
 async function save(id,body){let code=200,result;await handover.create({db,params:{id},body,user:{id:1,role_id:1}},{status(n){code=n;return this;},json(v){result=v;return this;}});return {code,result};}
 const values={handover_status:'Completed',handover_date:'2026-12-17',warranty_start_date:'2026-12-17',training_completed:'Completed',app_demo_completed:'Completed',handover_manager:'  QA Custom Handover Person  '};
 ok((await save(1,values)).code===201,'Actual handover completes with custom name and explicit training/demo');
 const [[saved]]=await db.query('SELECT handover_manager,training_completed,app_demo_completed FROM project_handover WHERE project_id=1');
 ok(saved.handover_manager==='QA Custom Handover Person'&&saved.app_demo_completed==='Completed','Actual custom name and demo persist');
 for(const stage of ['Subsidy Applied','Subsidy Received']){await model.updateProjectStage(db,1,stage,1,'QA manual choice');const [[row]]=await db.query('SELECT stage FROM projects WHERE id=1');ok(row.stage===stage,'Manual '+stage+' persists');}
 const [trackers]=await db.query('SELECT portal_status,amount_received,utr_number FROM subsidy_applications WHERE project_id=1');
 ok(trackers.every(row=>row.portal_status!=='subsidy_credited'&&!Number(row.amount_received)&&!row.utr_number),'Manual project stages never fabricate credit receipt');
 await sync.syncProject(db,1,1);const [[retained]]=await db.query('SELECT stage FROM projects WHERE id=1');ok(retained.stage==='Subsidy Received','Automatic sync does not undo manual milestone with an incomplete tracker');
 await assert.rejects(()=>model.updateProjectStage(db,2,'Subsidy Received',1),/handover/i);checks++;
 ok((await save(2,{...values,app_demo_completed:'Pending'})).code===422,'App demo remains required for completed handover');
 await db.query("INSERT INTO project_handover(project_id,handover_status,handover_date,training_completed,app_demo_completed) VALUES (3,'Completed','2026-12-17','Completed','Completed')");
 await assert.rejects(()=>model.updateProjectStage(db,3,'Subsidy Applied',1),/not applicable/i);checks++;
 const [logs]=await db.query("SELECT notes FROM project_stage_logs WHERE project_id=1 AND to_stage='Subsidy Received'");ok(logs.some(row=>row.notes.includes('credit receipt unchanged')),'Manual stage is explicitly audited without receipt claim');
 console.log('PASS '+checks+' actual isolated handover/manual subsidy checks; synthetic records only.');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(db)await db.end();if(admin){await admin.query('DROP DATABASE `'+name+'`');await admin.end();}process.exit(process.exitCode||0);});

