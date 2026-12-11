const model = require('../models/leadModel');
const timeline = require('./leadActivityTimeline');
const ready = new WeakMap();
const owned = new Set(['lead_activity_logs','lead_followups','lead_assignments','lead_custom_values','crm_lead_event_outbox','crm_followup_mail_jobs']);
const fail = (message,status=400) => { throw Object.assign(new Error(message),{status}); };
const ident = name => { if (!/^[a-zA-Z0-9_]+$/.test(name)) fail('Unsupported relationship table.',409); return '`'+name+'`'; };
async function ensure(db) {
  await timeline.ensure(db);
  if (!ready.has(db)) ready.set(db,db.query(`CREATE TABLE IF NOT EXISTS crm_lead_lifecycle_audit (
    id BIGINT PRIMARY KEY AUTO_INCREMENT, lead_id BIGINT NOT NULL, action VARCHAR(32) NOT NULL,
    actor_id BIGINT NOT NULL, counts JSON NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_lead_lifecycle (lead_id,created_at))`).catch(error=>{ready.delete(db);throw error;}));
  await ready.get(db);
}
function scope(user, alias='l') {
  const role=Number(user.role_id);
  if (role===1) return {sql:'',values:[]};
  if (role===2) return {sql:` AND (${alias}.assigned_to=? OR ${alias}.assigned_to IN (SELECT id FROM users WHERE manager_id=? AND role_id=3 AND is_deleted=0) OR ${require('../utils/managerScope').metaLead(alias)})`,values:[user.id,user.id]};
  if (role===3) return {sql:` AND (${alias}.assigned_to=? OR ${alias}.created_by=?)`,values:[user.id,user.id]};
  fail('Access denied.',403);
}
async function accessible(db,id,user,archived,lock=false) {
  const access=scope(user);
  const [rows]=await db.query(`SELECT l.* FROM leads l WHERE l.id=? AND l.is_deleted=?${access.sql}${lock?' FOR UPDATE':''}`,[id,archived?1:0,...access.values]);
  if (!rows.length) fail('Lead not found in your workspace.',404);
  return rows[0];
}
async function audit(db,id,action,user,counts={}) {
  await db.query('INSERT INTO crm_lead_lifecycle_audit (lead_id,action,actor_id,counts) VALUES (?,?,?,?)',[id,action,user.id,JSON.stringify(counts)]);
}
async function plan(db,lead) {
  const [columns]=await db.query("SELECT TABLE_NAME AS name FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND COLUMN_NAME='lead_id' ORDER BY TABLE_NAME");
  const counts={leads:1}, blockers=[];
  for (const column of columns) {
    if (['crm_lead_lifecycle_audit','crm_lead_delete_undo','crm_aisensy_jobs'].includes(column.name)) continue;
    const [[row]]=await db.query(`SELECT COUNT(*) AS n FROM ${ident(column.name)} WHERE lead_id=?`,[lead.id]);
    if (!Number(row.n)) continue;
    counts[column.name]=Number(row.n);
    if (!owned.has(column.name)) blockers.push({table:column.name,count:Number(row.n)});
  }
  const [references]=await db.query("SELECT TABLE_NAME AS table_name,COLUMN_NAME AS column_name FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='leads' AND COLUMN_NAME<>'lead_id'");
  for (const reference of references) {
    const [[row]]=await db.query(`SELECT COUNT(*) AS n FROM ${ident(reference.table_name)} WHERE ${ident(reference.column_name)}=?`,[lead.id]);
    if (Number(row.n)) { blockers.push({table:reference.table_name,count:Number(row.n)});counts[reference.table_name]=Number(row.n); }
  }
  if (lead.customer_id) blockers.push({table:'linked_customer',count:1});
  return {counts,blockers,can_delete:blockers.length===0,confirmation:lead.lead_code || String(lead.id)};
}
async function removeOwned(c,lead,user,deletion){
        for (const table of owned) {
          if (deletion.counts[table]) await c.query(`DELETE FROM ${ident(table)} WHERE lead_id=?`,[lead.id]);
        }
        const [tables]=await c.query("SELECT TABLE_NAME AS name FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='crm_duplicate_links'");
        if (tables.length) await c.query("DELETE FROM crm_duplicate_links WHERE (record_type='lead' AND record_id=?) OR (original_type='lead' AND original_id=?)",[lead.id,lead.id]);
        await audit(c,lead.id,'permanently_deleted',user,deletion.counts);
        await c.query('DELETE FROM leads WHERE id=?',[lead.id]);
}
async function list(req,res) {
  try {
    if (![1,2].includes(Number(req.user.role_id))) fail('Only managers and Super Admin can view archived leads.',403);
    await ensure(req.db);
    const access=scope(req.user), page=Math.max(1,Math.floor(Number(req.query.page)||1)),limit=25;
    const term=String(req.query.search || '').slice(0,150);
    const search=term?' AND (l.customer_name LIKE ? OR l.lead_code LIKE ?)':'';
    const values=[...access.values,...(term?['%'+term+'%','%'+term+'%']:[])];
    const where=`WHERE l.is_deleted=1${access.sql}${search}`;
    const [[count]]=await req.db.query(`SELECT COUNT(*) AS total FROM leads l ${where}`,values);
    const [rows]=await req.db.query(`SELECT l.id,l.lead_code,l.customer_name,l.status,u.full_name AS assigned_to_name,
      (SELECT MAX(a.created_at) FROM crm_lead_lifecycle_audit a WHERE a.lead_id=l.id AND a.action='archived') AS archived_at
      FROM leads l LEFT JOIN users u ON u.id=l.assigned_to ${where} ORDER BY l.id DESC LIMIT ? OFFSET ?`,[...values,limit,(page-1)*limit]);
    res.json({success:true,data:rows,total:Number(count.total),page,limit});
  } catch(error) { respond(res,error); }
}
function respond(res,error) {
  if (!error.status) console.error('Lead lifecycle failed:',error.code || error.name);
  return res.status(error.status || 500).json({success:false,message:error.status?error.message:'Could not complete this lead action.'});
}
function action(kind) {
  return async(req,res)=>{
    let c;
    try {
      const role=Number(req.user.role_id);
      if (![1,2].includes(role) || (['purge','preview','audit'].includes(kind)&&role!==1)) fail('Access denied.',403);
      await ensure(req.db);
      if (kind==='audit') {
        const [rows]=await req.db.query('SELECT id,lead_id,action,actor_id,counts,created_at FROM crm_lead_lifecycle_audit ORDER BY id DESC LIMIT 100');
        return res.json({success:true,data:rows});
      }
      if (kind==='preview' || kind==='deleteCheck') {
        const lead=await accessible(req.db,req.params.id,req.user,kind==='preview');
        return res.json({success:true,data:await plan(req.db,lead)});
      }
      c=await req.db.getConnection();await c.beginTransaction();
      // Permanent delete is intentionally available from the active workspace
      // for this CRM flow; archive/restore remains a separate lifecycle path.
      const lead=await accessible(c,req.params.id,req.user,!['archive','purge','delete'].includes(kind),true);
      if (kind==='archive') {
        const [surveys]=await c.query("SELECT id FROM site_surveys WHERE lead_id=? AND status='scheduled' LIMIT 1",[lead.id]);
        if (surveys.length) fail('Cancel the booked survey before archiving this lead.',409);
        await c.query('UPDATE leads SET is_deleted=1,updated_at=CURRENT_TIMESTAMP WHERE id=?',[lead.id]);
        await c.query("INSERT INTO lead_activity_logs (lead_id,action_type,remark,performed_by) VALUES (?,'Lead Archived','Archived from the active lead workspace.',?)",[lead.id,req.user.id]);
        await audit(c,lead.id,'archived',req.user);
      } else if (kind==='restore') {
        await c.query('UPDATE leads SET is_deleted=0,updated_at=CURRENT_TIMESTAMP WHERE id=?',[lead.id]);
        await c.query("INSERT INTO lead_activity_logs (lead_id,action_type,remark,performed_by) VALUES (?,'Lead Restored','Restored to the active lead workspace.',?)",[lead.id,req.user.id]);
        await audit(c,lead.id,'restored',req.user);
      } else {
        const deletion=await plan(c,lead);
        if (!deletion.can_delete) fail('This lead has linked business, survey or document records. Keep it archived and resolve those records through their own workspace before permanent deletion.',409);
        await removeOwned(c,lead,req.user,deletion);
      }
      await c.commit();c.release();c=null;
      return res.json({success:true,message:kind==='archive'?'Lead archived. It can be restored from Archived leads.':kind==='restore'?'Lead restored.':'Lead deleted.'});
    } catch(error) { if(c){await c.rollback();c.release();} return respond(res,error); }
  };
}
function idsFrom(body) {
  if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length>100 || body.ids.some(id=>!Number.isSafeInteger(Number(id))||Number(id)<=0)) fail('Select between 1 and 100 leads.');
  return [...new Set(body.ids.map(Number))].sort((a,b)=>a-b);
}
async function bulk(req,res) {
  try {
    const ids=idsFrom(req.body), type=req.body.action;
    if (!['assign','status','export','archive','delete'].includes(type)) fail('Choose a supported bulk action.');
    if (![1,2,3].includes(Number(req.user.role_id)) || (['assign','archive','delete'].includes(type)&&Number(req.user.role_id)===3)) fail('Access denied.',403);
    if (type==='export' && Number(req.user.role_id)!==1) fail('Only Admin can export leads.',403);
    if (type==='export') {
      const access=scope(req.user);
      const [rows]=await req.db.query(`SELECT l.* FROM leads l WHERE l.is_deleted=0 AND l.id IN (${ids.map(()=>'?').join(',')})${access.sql} ORDER BY l.id`,[...ids,...access.values]);
      if (rows.length!==ids.length) fail('Some selected leads are no longer available in your workspace. Refresh the selection.',409);
      await require('./leadCardActivity').decorate(req.db,rows,req.user.role_id);
      await ensure(req.db);
      for (const row of rows) await audit(req.db,row.id,'exported',req.user,{rows:1});
      const cell=value=>'"'+String(value??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';
      const header=['Lead ID','Name','Phone','Status','Next step','Next action at (IST)','Latest activity'];
      const csv='\ufeff'+[header,...rows.map(row=>[row.lead_code,row.customer_name,row.mobile_number,row.status,row.next_step?.label,row.next_step_at,row.latest_activity_text])].map(row=>row.map(cell).join(',')).join('\r\n');
      res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="selected-leads.csv"');return res.send(csv);
    }
    const results=[];
    const handler=['archive','delete'].includes(type)?action(type):require('./leadStatusActions').handler(type);
    // Each lead is permission-checked and committed independently. Failures never imply success.
    for (const id of ids) {
      let code=200,payload;
      const response={status(value){code=value;return this;},json(value){payload=value;return this;}};
      await handler({...req,params:{...req.params,id},body:{...req.body,confirm_contradiction:false,conflict_activity_id:undefined}},response);
      results.push({id,success:code<400 && payload?.success===true,message:payload?.message || 'Action failed.',code:payload?.code});
    }
    res.json({success:true,message:`${results.filter(row=>row.success).length} succeeded, ${results.filter(row=>!row.success).length} failed.`,data:results,succeeded:results.filter(row=>row.success).length,failed:results.filter(row=>!row.success).length});
  } catch(error) { respond(res,error); }
}
module.exports={list,action,bulk,ensure,accessible,plan,audit,removeOwned};
