'use strict';
const {fail}=require('./policy');
module.exports=async function lifecycleAccess(req,tool,args){
 if(tool.name==='saved_report_change'&&args.operation==='remove'&&Number.isSafeInteger(args.id)){
  // Source DELETE intentionally treats absent rows as a no-op. The assistant
  // must not claim that a missing or another user's definition was removed.
  const [[row]]=await req.db.query('SELECT id FROM crm_saved_reports WHERE id=? AND user_id=?',[args.id,req.user.id]);
  if(!row)fail('Saved report not found in your own definitions.',404);
 }
 if(tool.name==='saved_report_change'&&args.operation==='save'&&args.name&&args.config?.dataset&&args.config?.mode){
  // Validate actual catalogue fields and permissions before saving a definition.
  await require('../reportBuilder').run(req.db,req.user,{...args.config,page:0,pageSize:10});
 }
 if(tool.name==='project_archive'&&Number.isSafeInteger(args.id)&&Number(req.user.role_id)!==1){
  if(!await require('../field/workflow').resource(req.db,'project',args.id,req.user,false))fail('Project not found in your accessible work.',404);
 }
};
