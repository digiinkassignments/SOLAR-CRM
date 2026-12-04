async function decorate(db, rows, roleId) {
  if (!rows.length || ![1, 2, 3].includes(Number(roleId))) return;
  // A deferred notification/outbox write must not hide readable lead records.
  await require('./leadActivityEvents').drain(db,rows.map(row=>row.id)).catch(error => console.error('Lead card notification deferred:', error.code || error.name));
  await require('./leadActivityTimeline').ensure(db);
  const ids = rows.map(row => row.id);
  const placeholders = ids.map(() => '?').join(',');
  const v2=require('./activityV2');
  const [activity] = await db.query(`SELECT a.*,COALESCE(a.occurred_at,a.created_at) AS event_at,COALESCE(u.full_name,'System') AS actor_name,
    (SELECT COUNT(*) FROM lead_activity_logs c WHERE c.lead_id=a.lead_id AND ${v2.where('c')}) AS activity_count
    FROM lead_activity_logs a LEFT JOIN users u ON u.id=a.performed_by
    WHERE a.lead_id IN (${placeholders}) AND ${v2.where('a')} AND a.id=(SELECT b.id FROM lead_activity_logs b WHERE b.lead_id=a.lead_id AND ${v2.where('b')} ORDER BY COALESCE(b.occurred_at,b.created_at) DESC,COALESCE(b.sequence_id,b.id) DESC,b.id DESC LIMIT 1)`, ids);
  for(const item of activity){const rendered=await v2.present(db,{...item,event_type:item.action_type,text:item.remark,actor_id:item.performed_by,occurred_at:item.event_at});item.remark=rendered.text;item.action_type=rendered.event_type;item.created_at=item.event_at;}
  const [notes] = await db.query(`SELECT n.*,COALESCE(n.occurred_at,n.created_at) AS event_at,COALESCE(u.full_name,'System') AS actor_name FROM lead_activity_logs n LEFT JOIN users u ON u.id=n.performed_by
    WHERE n.lead_id IN (${placeholders}) AND ${v2.where('n')} AND (n.action_type IN ('Note','Manual Remark','Remark Added','Follow-up Added','Call','Phone Call','WhatsApp','Meeting','Site Visit') AND TRIM(COALESCE(n.remark,'')) NOT IN ('','NIL','Not recorded')) AND n.id=(SELECT x.id FROM lead_activity_logs x WHERE x.lead_id=n.lead_id AND ${v2.where('x')} AND (x.action_type IN ('Note','Manual Remark','Remark Added','Follow-up Added','Call','Phone Call','WhatsApp','Meeting','Site Visit') AND TRIM(COALESCE(x.remark,'')) NOT IN ('','NIL','Not recorded')) ORDER BY COALESCE(x.occurred_at,x.created_at) DESC,COALESCE(x.sequence_id,x.id) DESC,x.id DESC LIMIT 1)`,ids);
  const [edits] = await db.query(`SELECT e.lead_id,e.created_at,COALESCE(u.full_name,'System') AS actor_name FROM crm_lead_activity_audit e LEFT JOIN users u ON u.id=e.actor_id WHERE e.lead_id IN (${placeholders}) AND e.event_type='Lead Updated' AND e.id=(SELECT x.id FROM crm_lead_activity_audit x WHERE x.lead_id=e.lead_id AND x.event_type='Lead Updated' ORDER BY x.created_at DESC,x.id DESC LIMIT 1)`,ids);
  const latestEdits = new Map(edits.map(item=>[Number(item.lead_id),item]));
  const remarks = new Map(notes.map(item=>[Number(item.lead_id),{text:item.remark,actor_name:item.actor_name,created_at:item.event_at}]));
  const summaries = await require('./leadStateSummary').load(db, rows);
  const latest = new Map(activity.map(item => [Number(item.lead_id), item]));
  for (const row of rows) {
    row.latest_remark = remarks.get(Number(row.id)) || null;
    const event=latest.get(Number(row.id)), edit=latestEdits.get(Number(row.id));
    const update=edit && (!event?.created_at || new Date(edit.created_at).getTime()>=new Date(event.created_at).getTime()) ? edit : event;
    row.updated_by_name = update?.actor_name || row.created_by_name || 'System';
    row.last_updated_at = update?.created_at || row.updated_at || row.created_at;
    row.latest_activity = latest.get(Number(row.id)) || null;
    row.activity_count = Number(row.latest_activity?.activity_count || 0);
    row.latest_activity_text = row.latest_activity?.remark || row.latest_activity?.action_type || null;
    row.latest_activity_at = row.latest_activity?.created_at || null;
    Object.assign(row, summaries.get(Number(row.id)));
  }
}
module.exports = { decorate };
