const { ensureCommissioningTable, getCommissioning, createCommissioning, updateCommissioning } = require('../models/commissioningModel');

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
    await ensureCommissioningTable(req.db);
    const pid = await resolveNumericProjectId(req.db, req.params.id);
    const data = await getCommissioning(req.db, pid);
    res.json({ commissioning: data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.create = save;
exports.update = save;
async function save(req,res){
 try{await ensureCommissioningTable(req.db);
 const pid=await resolveNumericProjectId(req.db,req.params.id),flow=require('../services/projectStageFlow');
 const data=await flow.save(req.db,pid,req.user?.id||req.user?.userId,'commissioningModel','Start-Up saved.',result => result.overall_result==='Passed'?'Final Check':'Commissioning',async(c,project)=>{
 const existing=await getCommissioning(c,pid);
 const data=flow.clean('startup',req.body,existing||{});
      if(!data.commission_date || !String(data.commissioning_engineer||'').trim())flow.fail('Enter the start-up date and engineer name.');
      if(!require('../services/subsidyRules').dateOnly(data.commission_date))flow.fail('Enter a valid Start-Up Date.');
      for(const field of ['panel_output_voltage','ac_output_voltage'])if(data[field]==null||data[field]===''||!Number.isFinite(Number(data[field]))||Number(data[field])<0)flow.fail('Enter the panel wire voltage and output voltage.');
      if(project.installation_end_date && String(data.commission_date).slice(0,10)<require('../services/subsidyRules').dateOnly(project.installation_end_date))flow.fail('Start-Up Date cannot be before installation finishes.');
      data.certificate_number=existing?.certificate_number || `START-${pid}-${Date.now()}`;

 if(existing)await updateCommissioning(c,pid,data);else await createCommissioning(c,pid,data,req.user?.id||req.user?.userId);
 return await getCommissioning(c,pid);
 });
 res.json({message:'Start-Up saved.',commissioning:data,inspection:data,data});
 }catch(e){if(!e.status)console.error('commissioning save:',e.code||'SAVE_FAILED');res.status(e.status||500).json({message:e.status?e.message:'Could not save. Please retry.'});}
}
