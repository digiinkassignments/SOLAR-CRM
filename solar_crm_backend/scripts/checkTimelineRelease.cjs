require('dotenv').config({quiet:true});
const {masterDb}=require('../config/masterDb');
const {getClientPool}=require('../config/clientDb');
(async()=>{
 const [[tenant]]=await masterDb.query('SELECT id,db_name FROM clients WHERE subdomain=?',['digiinksolutions']);
 if(!tenant)throw new Error('Tenant missing');
 const db=getClientPool(tenant.db_name);
 const [leads]=await db.query("SELECT id FROM leads WHERE lead_code='LD000007' AND is_deleted=0");
 for(const lead of leads){
  const timeline=await require('../services/leadActivityTimeline').timeline(db,lead.id,{roleId:1,limit:100});
  console.log(JSON.stringify({lead_id:lead.id,total:timeline.total,loaded:timeline.data.length,events:timeline.data.map(e=>({id:e.id,type:e.event_type,actor:e.actor_name==='System'?'System':'User',related_type:e.related_type,related_id:e.related_id}))}));
 }
 const [charset]=await db.query("SELECT TABLE_NAME,TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('lead_activity_logs','site_surveys','projects')");
 console.log(JSON.stringify({charset}));
 const [[survey]]=await db.query('SELECT id,lead_id,assigned_engineer_id FROM site_surveys WHERE id=1');
 const [users]=await db.query("SELECT id,role_id FROM users WHERE is_deleted=0 AND status='Active' AND (role_id=1 OR role_id=4) ORDER BY role_id,id LIMIT 10");
 for(const user of users){
  const token=require('jsonwebtoken').sign({...user,client_id:tenant.id},process.env.JWT_SECRET,{expiresIn:'1m'});
  const response=await fetch(`https://digiinksolutions.solops.cloud/api/leads/${survey.lead_id}/logs/20/related`,{headers:{host:'digiinksolutions.solops.cloud',authorization:`Bearer ${token}`}});
  const result=await response.json();
  const allowed=Number(user.role_id)===1||Number(user.id)===Number(survey.assigned_engineer_id);
  if((response.status===200)!==allowed)throw Error(`Report permission check failed for role ${user.role_id}: ${response.status}`);
  if(response.status===200 && ('site_notes' in result.data || 'feasibility_notes' in result.data))throw Error('Internal fields exposed');
  console.log(JSON.stringify({report_role:user.role_id,assigned:Number(user.id)===Number(survey.assigned_engineer_id),status:response.status,field_count:result.data?Object.keys(result.data).length:0}));
 }
 process.exit(0);
})().catch(e=>{console.error(e.code||e.message);process.exit(1)});
