const { warrantySelection } = require('../services/amcPlans');
const {
  ensureWarrantyTable,
  getWarrantyAndVisits,
  createWarranty,
  updateWarranty,
  addServiceVisit,
  updateServiceVisit
} = require('../models/warrantyModel');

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
    await ensureWarrantyTable(req.db);
    await require('../services/projectProcurement').ensure(req.db);
    const pid = await resolveNumericProjectId(req.db, req.params.id);
    const data = await getWarrantyAndVisits(req.db, pid);
    res.json({
      warranty: data.warranty,
      visits: data.visits
    });
  } catch (err) {
    console.error('Warranty get error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.createOrUpdate = async (req, res) => {
  try {
    await ensureWarrantyTable(req.db);
    await require('../services/projectProcurement').ensure(req.db);
    const pid = await resolveNumericProjectId(req.db, req.params.id);
    await require('../services/amcPlans').ensure(req.db);
    const flow=require('../services/projectStageFlow');
    await flow.save(req.db,pid,req.user?.id||req.user?.userId,'warrantyModel','Warranty and service details saved.',null,async c=>{
    require('../services/amcPlans').markPrepared(c);
    const existing=await getWarrantyAndVisits(c,pid);
    if(req.body.serial_version!=null&&Number(req.body.serial_version)!==Number(existing.warranty?.serial_version||0))flow.fail('Serial numbers changed in Procurement. Reload before saving.',409);
    const [[handover]]=await c.query('SELECT * FROM project_handover WHERE project_id=? AND is_deleted=0 LIMIT 1',[pid]);
    if(handover?.handover_status!=='Completed')flow.fail('Complete Handover before adding warranty and service details.');
    const payload=await warrantySelection(c,{...existing.warranty,...req.body},existing.warranty);
    Object.assign(payload,require('../services/projectWarranty').fromHandover(handover));
    payload.warranty_certificate_no=existing.warranty?.warranty_certificate_no||`WAR-${pid}-${Date.now()}`;
    payload.amc_start_date=payload.amc_start_date || require('../services/projectWarranty').add(payload.free_service_end_date,0,1);
    if(payload.amc_plan_snapshot){const plan=payload.amc_plan_snapshot;payload.visit_frequency=plan.visit_frequency;
      if(req.body.amc_apply_plan){payload.amc_amount=plan.annual_amount;}
      if(!payload.amc_renewal_date&&payload.amc_start_date){const d=new Date(payload.amc_start_date+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+Number(plan.term_months));payload.amc_renewal_date=d.toISOString().slice(0,10);}}
    payload.amc_end_date=payload.amc_renewal_date;
    if(existing.warranty?.id)await updateWarranty(c,pid,payload);else await createWarranty(c,pid,payload,req.user?.id||req.user?.userId);
    const [[proc]]=await c.query('SELECT project_id FROM project_procurement WHERE project_id=? FOR UPDATE',[pid]);
    if(!proc){const base=(await require('../services/projectProcurement').get(req.db,pid,false)).rows;await c.query('INSERT INTO project_procurement(project_id,rows_json) VALUES (?,?)',[pid,JSON.stringify(base)]);}
    await c.query('UPDATE project_procurement SET panel_serial_numbers=?,inverter_serial_number=?,version=version+1,updated_by=? WHERE project_id=?',[payload.panel_serial_numbers||null,payload.inverter_serial_number||null,req.user?.id||req.user?.userId,pid]);
    });
    const data = await getWarrantyAndVisits(req.db, pid);
    res.status(200).json({
      message: 'Warranty & AMC saved successfully',
      warranty: data.warranty,
      visits: data.visits
    });
  } catch (err) {
    if (!err.status) console.error('Warranty save error:', err);
    res.status(err.status || 500).json({ message: err.status ? err.message : 'Server error' });
  }
};

exports.addVisit=(req,res)=>saveVisit(req,res,false);
exports.updateVisit=(req,res)=>saveVisit(req,res,true);
async function saveVisit(req,res,editing){try{
 await ensureWarrantyTable(req.db);await require('../services/projectProcurement').ensure(req.db);
 const pid=await resolveNumericProjectId(req.db,req.params.id),flow=require('../services/projectStageFlow');
 await flow.save(req.db,pid,req.user?.id||req.user?.userId,'warrantyModel',editing?'Service visit updated.':'Service visit added.',null,async c=>{
 if(editing){const [[visit]]=await c.query('SELECT id FROM project_service_visits WHERE id=? AND project_id=? AND is_deleted=0',[req.params.visitId,pid]);if(!visit)flow.fail('Service visit not found.',404);await updateServiceVisit(c,req.params.visitId,req.body);}
 else await addServiceVisit(c,pid,{...req.body,visit_date:req.body.visit_date||new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})},req.user?.id||req.user?.userId);
 });const data=await getWarrantyAndVisits(req.db,pid);res.status(editing?200:201).json({message:'Service visit saved.',...data});
 }catch(e){res.status(e.status||500).json({message:e.status?e.message:'Could not save service visit. Please retry.'});}}
