const { ensureFinalInspectionTable, getFinalInspection, createFinalInspection, updateFinalInspection } = require('../models/finalInspectionModel');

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

exports.get = async (req, res) => {
  try {
    await ensureFinalInspectionTable(req.db);
    const pid = await resolveNumericProjectId(req.db, req.params.id);
    const data = await getFinalInspection(req.db, pid);
    res.json({ finalInspection: data, inspection: data, data: data });
  } catch (err) { console.error(err); res.status(500).json({ message: 'Server error' }); }
};

exports.create = save;
exports.update = save;
async function save(req,res){
 try{await ensureFinalInspectionTable(req.db);
 const pid=await resolveNumericProjectId(req.db,req.params.id),flow=require('../services/projectStageFlow');
 const data=await flow.save(req.db,pid,req.user?.id||req.user?.userId,'finalInspectionModel','Final Check saved.',result => ['Passed','Approved'].includes(result.inspection_status)?'Handover':'Final Check',async(c,project)=>{
 const existing=await getFinalInspection(c,pid);
 const data=flow.clean('final',req.body,existing||{});
      const [[startup]]=await c.query('SELECT commissioning_engineer,inverter_display_status FROM project_commissioning WHERE project_id=? AND is_deleted=0 LIMIT 1',[pid]);
      const norm=v=>String(v||'').trim().replace(/\s+/g,' ').toLowerCase();
      if(norm(data.inspector_name) && norm(data.inspector_name)===norm(startup?.commissioning_engineer))flow.fail('Final Check must be done by someone other than the Start-Up engineer.');
      data.certificate_number=existing?.certificate_number || `CHECK-${pid}-${Date.now()}`;

 if(existing)await updateFinalInspection(c,pid,data);else await createFinalInspection(c,pid,data,req.user?.id||req.user?.userId);
 return await getFinalInspection(c,pid);
 });
 res.json({message:'Final Check saved.',finalInspection:data,inspection:data,data});
 }catch(e){if(!e.status)console.error('finalInspection save:',e.code||'SAVE_FAILED');res.status(e.status||500).json({message:e.status?e.message:'Could not save. Please retry.'});}
}
