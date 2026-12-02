const path=require('node:path');
// The parent controller already verifies lead access. Resolve only the exact saved document reference.
module.exports=async function document(db,entry,user,res){
 const m=require('./activityV2').meta(entry.metadata),id=Number(m.document_id),role=Number(user.role_id);if(!Number.isSafeInteger(id)||id<1)return res.sendStatus(404);
 let row,root;
 if(m.source_table==='survey_documents'){
  [[row]]=await db.query('SELECT d.original_name,d.stored_name,d.mime,s.assigned_engineer_id FROM survey_documents d JOIN site_surveys s ON s.id=d.survey_id WHERE d.id=? AND s.lead_id=?',[id,entry.lead_id]);root=path.resolve(__dirname,'../private/survey-documents');
 }else if(m.source_table==='crm_field_files'){
  [[row]]=await db.query("SELECT f.original_name,f.stored_name,f.mime,COALESCE(s.assigned_engineer_id,p.assigned_to) AS assigned_engineer_id FROM crm_field_files f JOIN crm_field_entries e ON e.id=f.entry_id LEFT JOIN site_surveys s ON e.resource_type='survey' AND s.id=e.resource_id LEFT JOIN projects p ON e.resource_type='project' AND p.id=e.resource_id WHERE f.id=? AND COALESCE(s.lead_id,p.lead_id)=?",[id,entry.lead_id]);root=path.resolve(__dirname,'../private/field');
 }else if(m.source_table==='customer_documents'){
  // Subsidy identity/bank documents retain their restricted visibility.
  if(role!==1)return res.sendStatus(403);
  [[row]]=await db.query('SELECT file_name AS original_name,file_url FROM customer_documents WHERE id=? AND lead_id=?',[id,entry.lead_id]);
  if(row&&!/^\/uploads\/documents\/[A-Za-z0-9_.-]+$/.test(row.file_url||''))return res.sendStatus(404);
  if(row)row.stored_name=path.basename(row.file_url);root=path.resolve(__dirname,'../uploads/documents');
 }else return res.sendStatus(404);
 if(!row||!row.stored_name||! /^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(row.stored_name))return res.sendStatus(404);
 if(role===4&&Number(row.assigned_engineer_id)!==Number(user.id))return res.sendStatus(403);
 res.set({'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
 return res.download(path.join(root,row.stored_name),row.original_name||'document',error=>{if(error&&!res.headersSent)res.sendStatus(404);});
};
