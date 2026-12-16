const rules = require('./subsidyRules');
const fail = (message,status=422) => {throw Object.assign(Error(message),{status});};
async function advance(db, project, target, actor, note) {
 const stages=rules.PROJECT_STAGES;
 const next=target && stages.indexOf(target)>stages.indexOf(project.stage)?target:project.stage;
 if(next!==project.stage)await db.query('UPDATE projects SET stage=?,stage_updated_at=NOW() WHERE id=?',[next,project.id]);
 await db.query('INSERT INTO project_stage_logs(project_id,from_stage,to_stage,changed_by,notes) VALUES (?,?,?,?,?)',[project.id,project.stage,next,actor,note]);
 project.stage=next;
}
async function save(db,pid,actor,modelName,note,target,work) {
 await require('../models/projectModel').ensureProjectTables(db);
 const c=await db.getConnection();
 try{require('../models/'+modelName).markPrepared?.(c);await c.beginTransaction();
 const [[project]]=await c.query('SELECT * FROM projects WHERE id=? AND is_deleted=0 FOR UPDATE',[pid]);
 if(!project)fail('Project not found.',404);
 const result=await work(c,project);
 await advance(c,project,typeof target==='function'?target(result):target,actor,note);
 await c.commit();return result;
 }catch(e){await c.rollback();throw e;}finally{c.release();}
}
function clean(kind,body,existing={}) {
 const data={...existing,...body};
 const remove={site:['overall_status','inspector_name','inspection_date','remarks','customer_signature_name','signature_date','signature_data'],startup:['anti_islanding_test','safety_shutdowns','grounding_check','earth_resistance_ohm','wiring_insulation','insulation_resistance_mohm','earth_leakage','customer_signature_name','customer_acknowledged','engineer_signoff','signature_data'],final:['customer_signature_name','customer_acknowledged','inspector_signoff','signature_data'],installation:['safety_checklist','supervisor_signoff','supervisor_signoff_time','signature_data']};
 // Removed controls cannot be supplied by older clients; preserve historical values.
 for(const k of remove[kind]||[])data[k]=existing[k]??null;
 return data;
}
module.exports={advance,save,clean,fail};
