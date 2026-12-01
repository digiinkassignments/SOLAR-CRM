require('dotenv').config({quiet:true});
const {masterDb}=require('../config/masterDb');
const {getClientPool}=require('../config/clientDb');
(async()=>{
 const [[tenant]]=await masterDb.query('SELECT db_name FROM clients WHERE subdomain=?',['digiinksolutions']);
 if(!tenant)throw Error('Tenant missing');const db=getClientPool(tenant.db_name);
 await db.query('CREATE TABLE IF NOT EXISTS crm_project_number_history (project_id BIGINT PRIMARY KEY,old_number VARCHAR(100) NOT NULL,new_number VARCHAR(100) NOT NULL,changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,reason VARCHAR(200) NOT NULL) CHARACTER SET utf8mb4');
 const c=await db.getConnection();let report=[];
 try{await c.beginTransaction();
 const [rows]=await c.query("SELECT p.id,p.project_number FROM projects p WHERE p.project_number REGEXP '^PROJ-[0-9]{4}-[A-F0-9]{16}$' AND EXISTS (SELECT 1 FROM site_surveys s WHERE s.project_id=p.id AND s.feasibility_verdict='Feasible') FOR UPDATE");
 for(const p of rows){const number=`PROJ-${p.project_number.split('-')[1]}-${String(p.id).padStart(5,'0')}`;const [[exists]]=await c.query('SELECT id FROM projects WHERE project_number=? AND id<>?',[number,p.id]);if(exists)throw Error('Project number collision');report.push({id:p.id,old:p.project_number,new:number});if(process.argv.includes('--apply')){await c.query('INSERT IGNORE INTO crm_project_number_history(project_id,old_number,new_number,reason) VALUES (?,?,?,?)',[p.id,p.project_number,number,'Lead timeline specification 1 Dec 2026']);await c.query('UPDATE projects SET project_number=? WHERE id=?',[number,p.id]);}}
 if(process.argv.includes('--apply'))await c.commit();else await c.rollback();
 console.log(JSON.stringify({applied:process.argv.includes('--apply'),projects:report}));
 }catch(e){await c.rollback();throw e;}finally{c.release();}process.exit(0);
})().catch(e=>{console.error(e.code||e.message);process.exit(1)});
