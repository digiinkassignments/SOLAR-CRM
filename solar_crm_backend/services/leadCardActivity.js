async function decorate(db, rows, roleId) {
  if (!rows.length || ![1, 2, 3].includes(Number(roleId))) return;
  await require('./leadActivityEvents').drain(db,rows.map(row=>row.id));
  await require('./leadActivityTimeline').ensure(db);
  const ids = rows.map(row => row.id);
  const placeholders = ids.map(() => '?').join(',');
  const [activity] = await db.query(`SELECT a.lead_id,a.id,a.action_type,a.remark,a.created_at,COALESCE(u.full_name,'System') AS actor_name,
    (SELECT COUNT(*) FROM lead_activity_logs c WHERE c.lead_id=a.lead_id AND c.is_deleted=0 AND c.action_type <> 'Feasible Survey Converted' AND NOT (c.action_type='Status Changed' AND COALESCE(c.remark,'') LIKE 'Survey:%')) AS activity_count
    FROM lead_activity_logs a LEFT JOIN users u ON u.id=a.performed_by
    WHERE a.lead_id IN (${placeholders}) AND a.is_deleted=0 AND a.id=(SELECT b.id FROM lead_activity_logs b WHERE b.lead_id=a.lead_id AND b.is_deleted=0 ORDER BY b.created_at DESC,b.id DESC LIMIT 1)`, ids);
  const summaries = await require('./leadStateSummary').load(db, rows);
  const latest = new Map(activity.map(item => [Number(item.lead_id), item]));
  for (const row of rows) {
    row.latest_activity = latest.get(Number(row.id)) || null;
    row.activity_count = Number(row.latest_activity?.activity_count || 0);
    row.latest_activity_text = row.latest_activity?.remark || row.latest_activity?.action_type || null;
    row.latest_activity_at = row.latest_activity?.created_at || null;
    Object.assign(row, summaries.get(Number(row.id)));
  }
}
module.exports = { decorate };
