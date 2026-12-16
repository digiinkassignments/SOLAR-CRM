const {
  ensureInstallationLogsTable,
  getAllLogs,
  createLog,
  updateLog,
  saveLogPhotos
} = require('../models/installationLogModel');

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

exports.getLogs = async (req, res) => {
  try {
    await ensureInstallationLogsTable(req.db);
    const pid = await resolveNumericProjectId(req.db, req.params.id);
    const data = await getAllLogs(req.db, pid);
    res.json(data);
  } catch (err) {
    console.error('getLogs error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.createLog=(req,res)=>save(req,res,false);
exports.updateLog=(req,res)=>save(req,res,true);
async function save(req,res,editing){
 try{await ensureInstallationLogsTable(req.db);const pid=await resolveNumericProjectId(req.db,req.params.id),flow=require('../services/projectStageFlow');
 const data=await flow.save(req.db,pid,req.user?.id||req.user?.userId,'installationLogModel','Daily work update saved.','Installation In Progress',async(c)=>{
 const [[existing]]=editing?await c.query('SELECT * FROM installation_logs WHERE id=? AND project_id=? AND is_deleted=0 FOR UPDATE',[req.params.logId,pid]):[[null]];
 if(editing&&!existing)flow.fail('Daily update not found.',404);
 const data=flow.clean('installation',req.body,existing||{});
 const [[progress]]=await c.query('SELECT COALESCE(MAX(progress_percent),0) value FROM installation_logs WHERE project_id=? AND is_deleted=0',[pid]);
 if(!Number.isFinite(Number(data.progress_percent))||Number(data.progress_percent)<Number(progress.value)||Number(data.progress_percent)>100)flow.fail('Work progress cannot go down and must be between 0 and 100.');
 if(!data.work_done)flow.fail('Enter the work done today.');
 if(editing)await updateLog(c,req.params.logId,pid,data);else await createLog(c,pid,data,req.user?.id||req.user?.userId);
 return getAllLogs(c,pid);
 });res.status(editing?200:201).json({message:'Daily update saved.',...data});
 }catch(e){res.status(e.status||500).json({message:e.status?e.message:'Could not save daily update. Please retry.'});}
}

exports.uploadPhotos = async (req, res) => {
  try {
    await ensureInstallationLogsTable(req.db);
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ message: 'No photos uploaded.' });
    }
    const pid = await resolveNumericProjectId(req.db, req.params.id);

    let captionsMeta = [];
    if (req.body.captions) {
      try {
        captionsMeta = typeof req.body.captions === 'string' ? JSON.parse(req.body.captions) : req.body.captions;
      } catch (e) {
        captionsMeta = [];
      }
    }

    const photoObjects = files.map((f, idx) => {
      const meta = (Array.isArray(captionsMeta) && captionsMeta[idx]) ? captionsMeta[idx] : {};
      return {
        photo_url: `/uploads/installation/${f.filename}`,
        caption: meta.caption || null,
        photo_tag: meta.tag || 'During',
        file_name: f.originalname,
        file_size: f.size,
        latitude: meta.latitude !== undefined && meta.latitude !== null ? Number(meta.latitude) : null,
        longitude: meta.longitude !== undefined && meta.longitude !== null ? Number(meta.longitude) : null,
        accuracy_meters: meta.accuracy_meters !== undefined && meta.accuracy_meters !== null
          ? Number(meta.accuracy_meters)
          : (meta.accuracy !== undefined && meta.accuracy !== null ? Number(meta.accuracy) : null),
        gps_address: meta.gps_address || meta.gpsInfo || null,
        captured_at: meta.captured_at || meta.capturedAt || null,
        is_geo_tagged: meta.is_geo_tagged || meta.isGeoTagged ? 1 : 0,
      };
    });

    await saveLogPhotos(req.db, req.params.logId, photoObjects);
    const data = await getAllLogs(req.db, pid);
    res.status(201).json({
      success: true,
      message: 'Photos uploaded successfully',
      photos: photoObjects,
      ...data,
    });
  } catch (err) {
    console.error('uploadPhotos error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};
