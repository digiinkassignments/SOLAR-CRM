const assert = require('node:assert/strict');
const path = require('node:path');
if (process.env.RUN_SUBSIDY_SYNC_MYSQL_QA !== '1') {
  console.log('Set RUN_SUBSIDY_SYNC_MYSQL_QA=1 to run isolated subsidy integration checks.');
  process.exit(0);
}
const root = process.argv[2] || path.resolve(__dirname, '../..');
require(path.join(root, 'node_modules/dotenv')).config({
  path: path.join(root, '.env'),
  quiet: true,
});
const mysql = require(path.join(root, 'node_modules/mysql2/promise'));
const scratch = `qa_application_project_20261203_${Date.now()}`;
let admin, db, server;
const checks = [];
(async () => {
  const config = {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  };
  admin = await mysql.createConnection(config);
  const [[tenant]] = await admin.query(
    "SELECT db_name FROM db_digiink_master.clients WHERE subdomain='digiinksolutions' LIMIT 1"
  );
  const source = tenant?.db_name || process.env.DB_NAME;
  assert.match(source, /^\w+$/);
  assert.match(scratch, /^qa_application_project_20261203_\d+$/);
  await admin.query(
    `CREATE DATABASE \`${scratch}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  db = mysql.createPool({ ...config, database: scratch, connectionLimit: 5 });
  for (const table of [
    'roles',
    'users',
    'leads',
    'customers',
    'projects',
    'notifications',
    'site_surveys',
    'crm_field_tasks',
    'settings',
    'quotations',
    'stock_transactions',
    'stock_items',
    'stock_categories',
  ])
    await admin.query(`CREATE TABLE \`${scratch}\`.\`${table}\` LIKE \`${source}\`.\`${table}\``);
  async function seed(table, input) {
    const [columns] = await db.query(`SHOW COLUMNS FROM \`${table}\``);
    const data = { ...input };
    for (const c of columns)
      if (
        c.Null === 'NO' &&
        c.Default === null &&
        !c.Extra.includes('auto_increment') &&
        !(c.Field in data)
      ) {
        data[c.Field] = c.Type.startsWith('enum(')
          ? c.Type.match(/'([^']+)'/)[1]
          : /date|timestamp/.test(c.Type)
            ? '2026-11-19'
            : /int|decimal|float|double/.test(c.Type)
              ? 0
              : /json/.test(c.Type)
                ? '{}'
                : `qa-${input.id}-${c.Field}`.slice(
                    0,
                    Number(c.Type.match(/\((\d+)\)/)?.[1] || 80)
                  );
      }
    await db.query(`INSERT INTO \`${table}\` SET ?`, [data]);
  }
  for (const [id, role_name] of [
    [1, 'Super Admin'],
    [2, 'Manager'],
    [3, 'Sales'],
    [4, 'Site Engineer'],
    [7, 'Finance'],
    [8, 'Application Manager'],
  ])
    await seed('roles', { id, role_name, is_system: 1, status: 'Active' });
  for (const [id, role_id, manager_id] of [
    [1, 1, null],
    [2, 2, null],
    [3, 3, 2],
    [4, 4, null],
    [7, 7, null],
    [8, 8, null],
    [9, 3, null],
  ])
    await seed('users', { id, role_id, manager_id, status: 'Active', is_deleted: 0 });

  const acquire = db.getConnection.bind(db);
  db.getConnection = async()=>{const c=await acquire();const query=c.query.bind(c);c.query=async(...args)=>{try{return await query(...args)}catch(e){console.error('Scratch SQL error:',e.sqlMessage);throw e}};return c};
  const sync=require(path.join(root,'services/subsidySync'));await sync.prepare(db);
  await seed('leads',{id:201,customer_name:'Isolated project QA',assigned_to:3,is_deleted:0,solar_requirement:'Residential'});
  await seed('projects',{id:201,project_uuid:'PRJ-APP-QA',lead_id:201,stage:'Pre-Install Inspection',customer_name:'Isolated project QA',is_deleted:0,total_cost:100000,amount_received:0});
  const express=require(path.join(root,'node_modules/express')),jwt=require(path.join(root,'node_modules/jsonwebtoken'));
  // All business routes below use only this empty scratch tenant database.
  require(path.join(root,'middleware/clientDbMiddleware')).clientDbMiddleware=(req,res,next)=>next();
  const app=express();app.use(express.json());app.use((req,res,next)=>{req.db=db;req.clientInfo={id:42};next()});
  app.use(require(path.join(root,'middleware/portalContext')));
  app.use('/api/projects/:id/inspection',require(path.join(root,'routes/inspectionRoutes')));
  app.use('/api/projects/:id/installation-logs',require(path.join(root,'routes/installationLogRoutes')));
  app.use('/api/projects/:id/commissioning',require(path.join(root,'routes/commissioningRoutes')));
  app.use('/api/projects/:id/final-inspection',require(path.join(root,'routes/finalInspectionRoutes')));
  app.use('/api/projects/:id/handover',require(path.join(root,'routes/handoverRoutes')));
  app.use('/api/projects/:id/warranty',require(path.join(root,'routes/warrantyRoutes')));
  app.use('/api/projects',require(path.join(root,'routes/projectRoutes')));
  app.use('/api/amc-plans',require(path.join(root,'routes/amcPlanRoutes')));
  server=await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s))});
  const token=jwt.sign({id:8,role_id:8,client_id:42,portal_role:'application-manager'},process.env.JWT_SECRET,{expiresIn:'5m'});
  async function request(method,url,body,expected=200){const r=await fetch(`http://127.0.0.1:${server.address().port}/api${url}`,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const text=await r.text();assert.equal(r.status,expected,method+' '+url+' '+text);return text?JSON.parse(text):null}
  const prefix='/projects/201';
  await request('PUT',prefix,{notes:'Application Manager edit persisted'});
  assert.equal((await request('GET',prefix)).data.notes,'Application Manager edit persisted');checks.push('project edit saves and reloads');
  await request('PUT',prefix+'/stage',{stage:'Installation In Progress',notes:'QA transition'});
  assert.equal((await request('GET',prefix)).data.stage,'Installation In Progress');checks.push('project stage save is authorized');
  await request('PUT',prefix+'/stage',{stage:'Subsidy Received'},422);checks.push('controlled subsidy stages cannot be bypassed');
  await request('POST',prefix+'/inspection',{roof_condition:'Good',roof_area_sqft:450,inspector_name:'QA Application Manager',overall_status:'Pending'});
  await request('PUT',prefix+'/inspection',{roof_condition:'Good',roof_area_sqft:460,inspector_name:'QA Application Manager',overall_status:'Pending'});
  assert.equal(Number((await request('GET',prefix+'/inspection')).inspection.roof_area_sqft),460);checks.push('inspection create/update/reload persists');
  const log=await request('POST',prefix+'/installation-logs',{log_date:'2026-12-03',phase:'Structure',work_done:'QA isolated structure work',progress_percent:10},201);
  await request('PUT',prefix+'/installation-logs/'+log.logs[0].id,{log_date:'2026-12-03',phase:'Structure',work_done:'QA isolated updated work',progress_percent:20});
  assert((await request('GET',prefix+'/installation-logs')).logs.some(l=>l.work_done==='QA isolated updated work'));checks.push('installation log create/update/reload persists');
  await request('POST',prefix+'/commissioning',{overall_result:'Pending',commission_date:'2026-12-02',panel_output_voltage:400,ac_output_voltage:230,commissioning_engineer:'QA engineer',remarks:'Initial QA'},200);
  await request('PUT',prefix+'/commissioning',{overall_result:'Passed',commission_date:'2026-12-02',commissioning_engineer:'QA engineer',remarks:'Updated QA'});
  await request('PUT',prefix+'/stage',{stage:'Commissioning'});
  assert.equal((await request('GET',prefix+'/commissioning')).commissioning.remarks,'Updated QA');checks.push('commissioning create/update/reload persists');
  const complete={handover_status:'Completed',handover_date:'2026-12-03',training_completed:'Completed',app_demo_completed:'Completed',customer_signature:1};
  await request('POST',prefix+'/handover',complete,422);checks.push('handover prerequisites remain enforced');
  await request('POST',prefix+'/final-inspection',{inspection_status:'Pending',remarks:'Initial final QA'},200);
  await request('PUT',prefix+'/final-inspection',{inspection_status:'Approved',remarks:'Final QA approval'});
  assert.equal((await request('GET',prefix+'/final-inspection')).finalInspection.inspection_status,'Approved');checks.push('final inspection create/update/reload persists');
  await request('POST',prefix+'/warranty',{warranty_certificate_no:'QA-WAR-201'},422);checks.push('warranty requires completed handover');
  await request('POST',prefix+'/handover',{handover_status:'Pending',remarks:'Initial handover QA'},201);
  await request('PUT',prefix,{total_cost:100000,amount_received:100000});
  await request('PUT',prefix+'/handover',{...complete,remarks:'Completed handover QA'});
  assert.equal((await request('GET',prefix+'/handover')).handover.remarks,'Completed handover QA');checks.push('handover save/reload persists');
  await request('GET','/amc-plans');await request('POST','/amc-plans',{name:'Not permitted'},403);checks.push('AMC catalogue is readable; administrator-only plan edits stay blocked');
  await request('POST',prefix+'/warranty',{warranty_certificate_no:'QA-WAR-201',panel_product_warranty_years:12,remarks:'QA warranty'});
  const generatedCertificate=(await request('GET',prefix+'/warranty')).warranty.warranty_certificate_no;
  await request('PUT',prefix+'/warranty',{warranty_certificate_no:'QA-WAR-201-UPDATED',panel_product_warranty_years:12,amc_payment_status:'Paid'});
  const savedWarranty=(await request('GET',prefix+'/warranty')).warranty;assert.equal(savedWarranty.warranty_certificate_no,generatedCertificate);assert.equal(savedWarranty.amc_payment_status,'Paid');checks.push('warranty create/update/reload persists');
  await request('POST',prefix+'/warranty/visits',{visit_date:'2026-12-03',technician:'QA engineer',issue_reported:'QA test',resolution:'QA resolved',status:'Completed'},201);checks.push('service visit saves');
  await request('DELETE',prefix,undefined,403);await request('POST','/projects',{customer_name:'Blocked'},403);checks.push('project creation/deletion remain blocked');
  await db.query('UPDATE users SET role_id=3 WHERE id=8');await request('PUT',prefix,{notes:'Must not save'},401);checks.push('role downgrade immediately revokes project editing');
  console.log(JSON.stringify({passed:checks.length,checks},null,2));
})()
  .catch((error) => {
    console.error(error.stack);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    if (db) await db.end();
    if (admin) {
      assert.match(scratch, /^qa_application_project_20261203_\d+$/);
      await admin.query(`DROP DATABASE IF EXISTS \`${scratch}\``);
      await admin.end();
    }
    try {
      await require(path.join(root, 'config/db')).db.end();
    } catch {}
  });
