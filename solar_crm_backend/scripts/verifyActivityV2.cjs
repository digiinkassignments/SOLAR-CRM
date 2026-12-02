require('dotenv').config({quiet:true});
const assert=require('node:assert/strict'),jwt=require('jsonwebtoken');
const {masterDb}=require('../config/masterDb'),{getClientPool}=require('../config/clientDb');
(async()=>{
 const [[tenant]]=await masterDb.query('SELECT id,db_name FROM clients WHERE subdomain=?',['digiinksolutions']);const db=getClientPool(tenant.db_name);
 const timeline=require('../services/leadActivityTimeline'),model=require('../models/leadModel');await timeline.ensure(db);await require('../services/leadActivityEvents').prepare(db);
 const [leads]=await db.query('SELECT id FROM leads WHERE is_deleted=0 ORDER BY id');assert(leads.length);
 const [users]=await db.query('SELECT id,role_id FROM users WHERE role_id IN (1,2,3) AND status=? AND is_deleted=0',['Active']);
 for(const role of [1,2,3]){let user,lead;
  for(const candidate of users.filter(u=>Number(u.role_id)===role)){for(const item of leads)if(await model.isLeadAccessibleByUser(item.id,role,candidate.id,db)){user=candidate;lead=item;break;}if(lead)break;}
  if(!lead){console.log('SKIP live role '+role+': no currently accessible lead');continue;}const token=jwt.sign({...user,client_id:tenant.id},process.env.JWT_SECRET,{expiresIn:'1m'});
  const response=await fetch(`https://digiinksolutions.solops.cloud/api/leads/${lead.id}/logs?limit=100`,{headers:{authorization:'Bearer '+token}}),body=await response.json();assert.equal(response.status,200,body.message);
  const entries=body.data.data;for(let i=0;i<entries.length;i++){const entry=entries[i];assert(entry.actor_name);assert(entry.text);assert(Array.isArray(entry.details));assert.notEqual(entry.event_type,'Lead Closed');if(entry.event_type!=='Note')assert(!/\d{4}-\d{2}-\d{2}|Customer mein|Not recorded|\bNIL\b/.test(entry.text));if(i){const a=entries[i-1],b=entry;const delta=new Date(a.occurred_at)-new Date(b.occurred_at);assert(delta>0||delta===0&&Number(a.sequence_id)>=Number(b.sequence_id));}}
  if(entries.length){const edit=await fetch(`https://digiinksolutions.solops.cloud/api/leads/${lead.id}/logs/${entries[0].id}`,{method:'PATCH',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({text:'immutable test'})});assert.equal(edit.status,403);}
  console.log('PASS live timeline order, templates, immutable history and access for role '+role);
 }
 const c=await db.getConnection();try{await c.beginTransaction();const leadId=leads[0].id,user=users.find(u=>Number(u.role_id)===1),tag='activity-v2-qa-'+Date.now();const now=Date.now();
  await timeline.record(c,{leadId,eventType:'Call',actorId:user.id,text:'',occurredAt:new Date(now-120000),metadata:{qa_tag:tag,call_outcome:'No answer',next_action:'Call again',next_follow_up_date:'2050-12-01',next_follow_up_time:'11:00'}});
  await timeline.record(c,{leadId,eventType:'Lead Assigned',actorId:user.id,newValue:String(user.id),occurredAt:new Date(now-120000),metadata:{qa_tag:tag,assigned_to_name:'QA owner'}});
  await timeline.record(c,{leadId,eventType:'Status Changed',actorId:user.id,oldValue:'New Lead',newValue:'Contacted',occurredAt:new Date(now-60000),metadata:{qa_tag:tag}});
  const result=await timeline.timeline(c,leadId,{roleId:1,limit:100});assert.deepEqual(result.data.filter(e=>e.metadata.qa_tag===tag).map(e=>e.event_type),['Status Changed','Assigned','Call']);
  const [[before]]=await c.query('SELECT COUNT(*) AS n FROM lead_activity_logs WHERE lead_id=?',[leadId]);
  await model.addFollowup(leadId,{note:'',followup_type:'Call',call_outcome:'No answer',next_action:'Call again',next_follow_up_date:'2050-12-01',next_follow_up_time:'11:00'},user.id,c);
  const [[after]]=await c.query('SELECT COUNT(*) AS n FROM lead_activity_logs WHERE lead_id=?',[leadId]);assert.equal(Number(after.n)-Number(before.n),1);
  const [[auditBefore]]=await c.query('SELECT COUNT(*) AS n FROM crm_lead_activity_audit WHERE lead_id=?',[leadId]);await timeline.record(c,{leadId,eventType:'Report Downloaded',actorId:user.id,text:'QA'});const [[auditAfter]]=await c.query('SELECT COUNT(*) AS n FROM crm_lead_activity_audit WHERE lead_id=?',[leadId]);assert.equal(Number(auditAfter.n)-Number(auditBefore.n),1);
  await c.rollback();console.log('PASS real database occurrence/tie ordering, one-row outcome and technical audit; all QA writes rolled back');
 }catch(e){await c.rollback();throw e;}finally{c.release();}process.exit(0);
})().catch(e=>{console.error(e.message);process.exit(1)});
