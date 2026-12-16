const { ensureInspectionTable, getInspectionByProject, createInspection, updateInspection } = require('../models/inspectionModel');

const resolveNumericProjectId = async (db, idOrUuid) => {
  if (!idOrUuid) return null;
  if (/^\d+$/.test(String(idOrUuid))) {
    return parseInt(idOrUuid, 10);
  }
  const [rows] = await db.query(
    "SELECT id FROM projects WHERE project_uuid = ? OR project_number = ? LIMIT 1",
    [idOrUuid, idOrUuid]
  );
  return rows[0]?.id || idOrUuid;
};

exports.getInspection = async (req, res) => {
  try {
    const db = req.db;
    await ensureInspectionTable(db);
    const pid = await resolveNumericProjectId(db, req.params.id);
    const data = await getInspectionByProject(db, pid);
    res.json({ inspection: data, data });
  } catch (err) {
    console.error('getInspection error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.createInspection = save;
exports.updateInspection = save;
async function save(req,res){
 try{await ensureInspectionTable(req.db);
 const pid=await resolveNumericProjectId(req.db,req.params.id),flow=require('../services/projectStageFlow');
 const data=await flow.save(req.db,pid,req.user?.id||req.user?.userId,'inspectionModel','Site Check saved.','Procurement',async(c,project)=>{
 const [[existing]]=await c.query('SELECT * FROM project_inspections WHERE project_id=? AND is_deleted=0 LIMIT 1',[pid]);
 const data=flow.clean('site',req.body,existing||{});
 if(existing)await updateInspection(c,pid,data);else await createInspection(c,pid,data,req.user?.id||req.user?.userId);
 return await getInspectionByProject(c,pid);
 });
 res.json({message:'Site Check saved.',inspection:data,inspection:data,data});
 }catch(e){if(!e.status)console.error('inspection save:',e.code||'SAVE_FAILED');res.status(e.status||500).json({message:e.status?e.message:'Could not save. Please retry.'});}
}
