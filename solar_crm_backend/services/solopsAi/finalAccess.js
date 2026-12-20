'use strict';
const {createHash}=require('node:crypto');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const positive=id=>Number.isSafeInteger(id)&&id>0,fail=(message,status=409)=>{throw Object.assign(Error(message),{status});};
async function asset(req,args){
 if(!positive(args.id)||!['template','group'].includes(args.kind))return null;
 const table=args.kind==='template'?'crm_announcement_templates':'crm_announcement_groups';
 const [[row]]=await req.db.query('SELECT * FROM '+table+' WHERE id=?',[args.id]);
 if(!row)fail('Selected saved email asset not found.',404);
 if(args.kind==='template')return {id:row.id,kind:'template',name:row.name,content_fingerprint:digest([row.subject,row.html,row.updated_at])};
 const [contacts]=await req.db.query('SELECT id,name,email FROM crm_announcement_contacts WHERE group_id=? ORDER BY id LIMIT 10001',[args.id]);
 if(contacts.length>10000)fail('Review this large group in the original announcement workspace.');
 return {id:row.id,kind:'group',name:row.name,revision:row.revision,contacts:contacts.length,membership_fingerprint:digest(contacts)};
}
async function rate(req){
 const [[row]]=await req.db.query('SELECT per_minute,sendgrid_public_key FROM crm_announcement_settings WHERE id=1');
 if(!row)fail('Initialize company announcement settings first.');return row;
}
async function finalAccess(req,tool,args){
 if(tool.name==='report_workspace'&&args.view==='drilldown'&&args.type!==undefined&&!['leads','projects','invoices'].includes(args.type))fail('Choose a supported drill-down record type.',400);
 if(tool.name==='report_workspace'&&args.view==='pack'&&args.type!==undefined&&!['executive','sales','projects','financial'].includes(args.type))fail('Choose a supported report pack.',400);
 if(tool.name==='announcement_saved_asset_remove')await asset(req,args);
 if(tool.name==='subsidy_rejection_record'){
  await require('./acceptanceAccess')(req,{name:'subsidy_reconciliation_view'},args);
  for(const key of ['rejection_category','rejection_reason','fix_task'])if(args[key]!==undefined&&!String(args[key]).trim())fail('Supply the actual '+key.replaceAll('_',' ')+'.',400);
  if(positive(args.lead_id)){
   const [[lead]]=await req.db.query('SELECT id FROM leads WHERE id=? AND is_deleted=0',[args.lead_id]);if(!lead)fail('Active linked lead not found.',404);
  }
 }
}
finalAccess.snapshot=async(req,tool,args)=>{
 if(!tool.finalSnapshot)return null;
 if(tool.name==='announcement_saved_asset_remove')return asset(req,args);
 if(tool.name==='announcement_rate_limit'){const row=await rate(req);return {per_minute:row.per_minute,verification_key_fingerprint:digest(row.sendgrid_public_key||null)};}
 if(tool.name==='subsidy_rejection_record'&&positive(args.lead_id)){
  const [[row]]=await req.db.query('SELECT id,lead_id,project_id,portal_status,last_completed_stage,rejection_category,rejection_fix_task,updated_at FROM subsidy_applications WHERE lead_id=? ORDER BY id DESC LIMIT 1',[args.lead_id]);
  if(!row)fail('Create or locate the actual subsidy application before recording its rejection.',404);
  if(args.project_id&&Number(row.project_id)!==Number(args.project_id))fail('Tracker and requested project do not match.',409);return row;
 }
 return null;
};
// Trusted server-only body hook. Never adds the key to provider-visible args/results.
finalAccess.body=async(req,tool,args,body)=>{
 if(tool.name!=='announcement_rate_limit')return body;
 const row=await rate(req);return {per_minute:args.per_minute,sendgrid_public_key:row.sendgrid_public_key||''};
};
finalAccess.projectReportPack=body=>body.data?.pack?{data:{pack:body.data.pack,generated_at:body.data.generated_at,sections:Object.fromEntries(Object.entries(body.data.sections||{}).filter(([key])=>['leads','projects','invoices'].includes(key)).map(([key,rows])=>[key,Array.isArray(rows)?rows.slice(0,50):[]])),source_row_limit:500,ai_sample_limit:50}}:body;
module.exports=finalAccess;
