'use strict';
// Must run at prepare AND confirmation. Snapshot facts must join the action hash.
const {createHash}=require('node:crypto');
const fail=(message,status=409)=>{throw Object.assign(Error(message),{status});};
const positive=id=>Number.isSafeInteger(id)&&id>0;
async function currentEditor(req){
 const [[actor]]=await req.db.query('SELECT u.id,u.role_id,u.status,u.is_deleted,r.role_name FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=?',[req.user.id]);
 if(!actor||actor.is_deleted||actor.status!=='Active'||!(Number(actor.role_id)===1||actor.role_name==='Application Manager'))fail('Current subsidy editor access is required.',403);
}
async function lead(req,id){
 if(!positive(id))return null;
 const row=await require('../salesWorkflow').scopedLead(req.db,id,req.user);
 if(!row)fail('Lead not found in your accessible records.',404);
 return row;
}
async function subsidyAssociation(req,row){
 let sql,id;
 if(row.subsidy_id){sql='SELECT id FROM subsidy_applications WHERE id=?';id=row.subsidy_id;}
 else if(row.project_id){sql='SELECT id FROM projects WHERE id=? AND is_deleted=0';id=row.project_id;}
 else if(row.lead_id){sql='SELECT id FROM leads WHERE id=? AND is_deleted=0';id=row.lead_id;}
 else fail('Associated tracker or business record not found.',404);
 const [[parent]]=await req.db.query(sql,[id]);
 if(!parent)fail('Associated tracker or business record not found.',404);
}
async function acceptanceAccess(req,tool,args){
 if(tool.name==='lead_occasion_greeting'){
  await lead(req,args.lead_id);
  if(args.custom_message!==undefined&&!String(args.custom_message).trim())fail('Supply the actual greeting text.',400);
  if(args.channel==='email'&&args.subject!==undefined&&!String(args.subject).trim())fail('Supply the actual email subject.',400);
 }
 if(tool.name==='customer_tax_policy_save'&&args.type==='Residential'&&args.gst_applicable===false){
  if(args.ca_confirmed!==true||!String(args.acknowledgement_name||'').trim())fail('Explicit user CA confirmation and acknowledgement name are required.',400);
 }
 if(tool.name==='duplicate_lead_merge'&&positive(args.source_id)&&positive(args.target_id)){
  if(args.source_id===args.target_id)fail('Select two different leads.',400);
  const [a,b]=await Promise.all([lead(req,args.source_id),lead(req,args.target_id)]);
  const normalize=require('../duplicateRecords').normalize;
  if(!normalize(a.mobile_number)||normalize(a.mobile_number)!==normalize(b.mobile_number))fail('Only duplicate leads with the same primary mobile can be merged.',400);
  const [customers]=await req.db.query('SELECT id FROM customers WHERE lead_id IN (?,?) OR id IN (?,?) ORDER BY id',[args.source_id,args.target_id,a.customer_id||0,b.customer_id||0]);
  if(customers.length>1)fail('Separate customer accounts must be reconciled before merging.');
 }
 if(tool.name==='lead_lifecycle_delete'&&args.operation==='selected'&&Array.isArray(args.ids)&&(!args.ids.length||new Set(args.ids).size!==args.ids.length))fail('Choose a nonempty distinct list of exact lead IDs.',400);
 if(['subsidy_document_review','subsidy_fix_resolve','subsidy_reconciliation_view'].includes(tool.name))await currentEditor(req);
 if(tool.name==='subsidy_document_review'&&positive(args.docId)){
  const [[row]]=await req.db.query('SELECT id,lead_id,project_id,subsidy_id FROM customer_documents WHERE id=?',[args.docId]);
  if(!row||!(row.lead_id||row.project_id||row.subsidy_id))fail('Associated subsidy document not found.',404);
  await subsidyAssociation(req,row);
  if(args.verification_status==='rejected'&&!String(args.rejection_reason||'').trim())fail('Supply the explicit document rejection reason.',400);
 }
 if(tool.name==='subsidy_fix_resolve'&&positive(args.id)){
  const [[row]]=await req.db.query('SELECT id,lead_id,subsidy_id,fix_status FROM subsidy_rejection_logs WHERE id=?',[args.id]);
  if(!row||!(row.lead_id||row.subsidy_id))fail('Associated rejection fix not found.',404);
  await subsidyAssociation(req,row);
  if(row.fix_status==='resolved')fail('This rejection fix is already resolved.');
 }
}
acceptanceAccess.snapshot=async(req,tool,args)=>{
 if(!tool.acceptanceSnapshot)return null;
 if(tool.name==='my_profile_photo_remove'){
  const [[row]]=await req.db.query('SELECT id,profile_image FROM users WHERE id=? AND is_deleted=0',[req.user.id]);
  if(!row?.profile_image)fail('You do not currently have a profile photo.');
  return {id:row.id,has_photo:true,photo_fingerprint:createHash('sha256').update(String(row.profile_image)).digest('hex')};
 }
 if(['lead_delete_request','lead_lifecycle_delete'].includes(tool.name)){
  const ids=tool.name==='lead_lifecycle_delete'&&args.operation==='selected'?args.ids:[args.id];
  if(!Array.isArray(ids)||!ids.length||ids.some(id=>!positive(id)))return null;
  const lifecycle=require('../leadLifecycle'),facts=[];
  for(const id of ids){const row=await lifecycle.accessible(req.db,id,req.user,false);const plan=await lifecycle.plan(req.db,row);if(!plan.can_delete)fail('This lead has linked business records. Review the source lifecycle before deleting.');facts.push({id,lead_code:row.lead_code,updated_at:row.updated_at,assigned_to:row.assigned_to,status:row.status,counts:plan.counts,can_delete:plan.can_delete});}
  return facts;
 }
 if(tool.name==='duplicate_lead_merge'){
  if(!positive(args.source_id)||!positive(args.target_id))return null;
  const [rows]=await req.db.query('SELECT id,customer_id,customer_name,mobile_number,status,assigned_to,remark,updated_at FROM leads WHERE id IN (?,?) AND is_deleted=0 ORDER BY id',[args.source_id,args.target_id]);
  if(rows.length!==2)fail('Both selected leads must remain active.',404);
  const [customers]=await req.db.query('SELECT id,lead_id FROM customers WHERE lead_id IN (?,?) OR id IN (?,?) ORDER BY id',[args.source_id,args.target_id,rows[0].customer_id||0,rows[1].customer_id||0]);
  return {leads:rows,customer_links:customers};
 }
 if(tool.name==='lead_occasion_greeting'&&positive(args.lead_id)){
  const row=await lead(req,args.lead_id);return {id:row.id,customer_name:row.customer_name,email:row.email,mobile_number:row.mobile_number,date_of_birth:row.date_of_birth,anniversary_date:row.anniversary_date,updated_at:row.updated_at};
 }
 if(tool.name==='subsidy_document_review'&&positive(args.docId)){
  const [[row]]=await req.db.query('SELECT id,lead_id,project_id,subsidy_id,document_type,verification_status,rejection_reason,file_url,uploaded_at FROM customer_documents WHERE id=?',[args.docId]);
  if(!row)fail('Document not found.',404);
  const {file_url,...facts}=row;return {...facts,file_fingerprint:createHash('sha256').update(String(file_url||'')).digest('hex')};
 }
 if(tool.name==='subsidy_fix_resolve'&&positive(args.id)){
  const [[row]]=await req.db.query('SELECT id,lead_id,subsidy_id,fix_task,fix_status,resolved_at FROM subsidy_rejection_logs WHERE id=?',[args.id]);
  if(!row)fail('Rejection fix not found.',404);return row;
 }
 return null;
};
module.exports=acceptanceAccess;
