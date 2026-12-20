const { ensureHandoverTable, getHandover, createHandover, updateHandover } = require('../models/handoverModel');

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
    await ensureHandoverTable(req.db);
    const pid = await resolveNumericProjectId(req.db, req.params.id);
    const data = await getHandover(req.db, pid);
    const [[project]] = await req.db.query('SELECT id,lead_id,total_cost,amount_received FROM projects WHERE id=? AND is_deleted=0', [pid]);
    if (!project) return res.status(404).json({ message: 'Project not found.' });
    const financials = await require('../services/handoverCompletion').load(req.db, project, data);
    res.json({ handover: data, financials });
  } catch (err) { console.error(err); res.status(500).json({ message: 'Server error' }); }
};

exports.create = async (req, res) => {
  return save(req, res, true);
};

exports.update = async (req, res) => {
  return save(req, res, false);
};

async function save(req, res, create) {
  let connection;
  try {
    const sync = require('../services/subsidySync');
    const rules = require('../services/subsidyRules');
    await sync.prepare(req.db);
    const pid = await resolveNumericProjectId(req.db, req.params.id);
    connection = await req.db.getConnection();
    require('../models/handoverModel').markPrepared(connection);
    sync.markPreparedConnection(connection);
    await connection.beginTransaction();
    const [[project]] = await connection.query('SELECT * FROM projects WHERE id=? AND is_deleted=0 FOR UPDATE', [pid]);
    if (!project) throw Object.assign(new Error('Project not found.'), { status: 404 });
    const existing = await getHandover(connection, pid);
    if (create && existing) throw Object.assign(new Error('Already exists. Use PUT.'), { status: 409 });
    if (!create && !existing) throw Object.assign(new Error('Save a handover record first.'), { status: 404 });
    const payload = { ...existing, ...req.body, signature_data:existing?.signature_data||null };
    if (payload.handover_manager != null) {
      if (typeof payload.handover_manager !== 'string' || payload.handover_manager.trim().length > 100)
        throw rules.invalid('Handover Done By must be a name of at most 100 characters.');
      payload.handover_manager = payload.handover_manager.trim();
    }
    const date=require('../services/subsidyRules').dateOnly;
    if(!existing && payload.amc_warranty_years==null)payload.amc_warranty_years=Number(project.subsidy_applicable)!==0?5:1;
    if(payload.handover_status==='Completed'&&!date(payload.handover_date))payload.handover_date=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
    if(payload.warranty_start_date&&date(payload.handover_date)&&date(payload.warranty_start_date)<date(payload.handover_date))throw rules.invalid('Warranty Start Date cannot be before Handover Date.');
    if (existing?.handover_status === 'Completed') {
      if (payload.handover_status !== 'Completed')
        throw Object.assign(new Error('Completed handover cannot be reopened through a subsidy correction.'), { status: 409 });
      if (rules.dateOnly(existing.handover_date) && rules.dateOnly(existing.handover_date) !== rules.dateOnly(payload.handover_date))
        throw Object.assign(new Error('Completed handover date is locked to protect the warranty start date.'), { status: 409 });
    }
    if (payload.handover_status === 'Completed') {
      await sync.assertHandover(connection, pid, payload);
      payload.warranty_start_date = rules.dateOnly(payload.warranty_start_date) || rules.dateOnly(payload.handover_date);
    }
    const financials = await require('../services/handoverCompletion').load(connection, project, existing);
    Object.assign(payload, { contract_value: financials.contract_value, amount_paid: financials.total_received,
      balance_due: financials.balance_due, payment_status: financials.balance_due === 0 ? 'Paid' : financials.total_received > 0 ? 'Partially Paid' : 'Pending' });
    const calendar=require('../services/projectWarranty');
    for(const [years,end,fallback] of [['module_warranty_years','module_warranty_end',25],['inverter_warranty_years','inverter_warranty_end',5],['workmanship_warranty_years','workmanship_warranty_end',5],['amc_warranty_years','amc_warranty_end',1]]){
      payload[years]=payload[years]??fallback;
      if(!Number.isInteger(Number(payload[years]))||Number(payload[years])<0||Number(payload[years])>100)throw rules.invalid('Enter warranty periods between 0 and 100 years.');
      payload[end]=calendar.add(payload.warranty_start_date,Number(payload[years]));
    }
    payload.first_service_due_date=payload.first_service_due_date||calendar.add(payload.handover_date,0,90);
    if (create) await createHandover(connection, pid, payload, req.user.id);
    else await updateHandover(connection, pid, payload);
    const [[tracker]] = await connection.query('SELECT * FROM subsidy_applications WHERE project_id=? FOR UPDATE', [pid]);
    await sync.syncLocked(connection, project, tracker, req.user.id);
    const data = await getHandover(connection, pid);
    await require('../services/projectStageFlow').advance(connection,project,null,req.user.id,'Handover details saved.');
    await connection.commit();
    res.status(create ? 201 : 200).json({ message: 'Handover saved', handover: data, financials });
  } catch (err) {
    if (connection) await connection.rollback();
    if (!err.status) console.error('Handover save:', err.code || err.message);
    res.status(err.status || 500).json({ message: err.status ? err.message : 'Unable to save handover. Please retry.' });
  } finally { if (connection) connection.release(); }
}
