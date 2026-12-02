const { isLeadAccessibleByUser } = require('../models/leadModel');

module.exports = async (req, res) => {
  try {
    const role = Number(req.user.role_id);
    if (![1, 2, 3, 4].includes(role) || (role !== 4 && !await isLeadAccessibleByUser(req.params.id, role, req.user.id, req.db))) {
      return res.status(403).json({ success: false, message: 'Lead access denied.' });
    }
    const [[saved]] = await req.db.query('SELECT id,lead_id,action_type,old_value,new_value,remark,metadata,related_type,related_id FROM lead_activity_logs WHERE id=? AND lead_id=? AND is_deleted=0', [req.params.entryId, req.params.id]);
    const entry = saved ? await require('../services/leadActivityLinks').resolve(req.db, saved) : null;
    if(entry?.action_type==='Document Uploaded'&&req.query.document==='1')return require('../services/leadActivityDocument')(req.db,entry,req.user,res);
    const specs = {
      survey: ['site_surveys', ['id','status','scheduled_date','scheduled_time','site_address','assigned_engineer_id','roof_type','roof_area_sqft','shadow_conditions','electrical_phase','sanctioned_load_kw','roof_orientation','roof_tilt_angle','roof_ownership','noc_status','feasibility_verdict','not_feasible_reason','proposed_capacity_kw','photos','completed_at']],
      quotation: ['quotations', ['id','quotation_number','status','created_at']],
      project: ['projects', ['id','project_number','stage','system_capacity_kw','created_at']],
    };
    const spec = specs[entry?.related_type];
    if (!spec || !entry.related_id) return res.status(404).json({ success: false, message: 'Related record not found.' });
    const [[row]] = await req.db.query(`SELECT ${spec[1].join(',')} FROM ${spec[0]} WHERE id=? AND lead_id=?`, [entry.related_id, req.params.id]);
    if (!row) return res.status(404).json({ success: false, message: 'Related record not found.' });
    if (role === 4 && (entry.related_type !== 'survey' || Number(row.assigned_engineer_id) !== Number(req.user.id))) return res.status(403).json({ success: false, message: 'Survey access denied.' });
    if (req.query.view === 'customer' && entry.related_type === 'project') {
      const [[customer]] = await req.db.query('SELECT c.id,c.customer_code,c.customer_name,c.mobile_number,c.address,c.city,c.state FROM customers c JOIN projects p ON p.customer_id=c.id WHERE p.id=? AND p.lead_id=?', [row.id, req.params.id]);
      if (!customer) return res.sendStatus(404);
      return res.json({success:true,data:customer});
    }
    if (entry.related_type === 'survey') {
      const [files] = await req.db.query("SELECT f.id,f.original_name,f.mime FROM crm_field_files f JOIN crm_field_entries e ON e.id=f.entry_id WHERE e.resource_type='survey' AND e.resource_id=? AND e.kind='survey' AND e.status IN ('Completed','Submitted','Approved')", [row.id]);
      if (req.query.file_id) {
        const file = files.find(item => String(item.id) === String(req.query.file_id));
        if (!file) return res.sendStatus(404);
        const [[stored]] = await req.db.query('SELECT stored_name FROM crm_field_files WHERE id=?', [file.id]);
        if (!/^[a-f0-9]{48}\.(pdf|jpg|png|webp)$/.test(stored?.stored_name || '')) return res.sendStatus(404);
        res.set('Cache-Control','private, no-store'); res.set('X-Content-Type-Options','nosniff');
        return res.sendFile(require('path').resolve(__dirname, '../private/field', stored.stored_name));
      }
      row.report_files = files;
    }
    res.json({ success: true, data: row });
  } catch (error) { console.error('Related activity failed:', error.code, error.message); res.status(500).json({ success: false, message: 'Could not load related activity record.' }); }
};
