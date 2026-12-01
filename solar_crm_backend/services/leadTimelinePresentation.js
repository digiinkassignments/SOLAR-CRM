const clean = value => value == null || /^(NIL|Not recorded|undefined|null)$/i.test(String(value).trim()) ? '' : String(value).trim();
async function present(db, entry) {
  let metadata = entry.metadata || {};
  if (typeof metadata === 'string') { try { metadata = JSON.parse(metadata); } catch { metadata = {}; } }
  entry = { ...entry, metadata: { ...metadata }, text: clean(entry.text) };
  if (/^Survey (Scheduled|Rescheduled|Cancelled)$/.test(entry.event_type) && entry.related_id) {
    const [[survey]] = await db.query('SELECT s.site_notes,s.scheduled_date,s.scheduled_time,u.full_name AS engineer_name FROM site_surveys s LEFT JOIN users u ON u.id=s.assigned_engineer_id WHERE s.id=? AND s.lead_id=?', [entry.related_id, entry.lead_id]);
    entry.metadata = { ...metadata, engineer_name: clean(metadata.engineer_name) || survey?.engineer_name, instructions: metadata.instructions || survey?.site_notes };
    // Dates come from the event snapshot, never the current rescheduled record.
  }
  if (entry.event_type === 'Moved to Customers' || (entry.event_type === 'Project Created' && /automatically from a feasible survey/i.test(entry.text))) {
    const [[project]] = await db.query('SELECT id,customer_id,project_number FROM projects WHERE id=? AND lead_id=?', [entry.related_id || metadata.project_id || 0, entry.lead_id]);
    if (project) {
      entry.event_type = 'Moved to Customers'; entry.actor_id = null; entry.actor_name = 'System'; entry.editable_until = null;
      entry.text = `Customer mein shift ho gaya. Project ${project.project_number} automatically ban gaya.`;
      entry.metadata = { ...metadata, customer_id: project.customer_id, project_id: project.id, automatic: true };
      entry.old_value = null; entry.new_value = null;
    }
  }
  if (['Survey Completed', 'Site survey completed'].includes(entry.event_type) && entry.related_id) {
    const [[survey]] = await db.query('SELECT s.feasibility_verdict,s.proposed_capacity_kw,s.not_feasible_reason,u.full_name AS engineer_name FROM site_surveys s LEFT JOIN users u ON u.id=s.assigned_engineer_id WHERE s.id=? AND s.lead_id=?', [entry.related_id, entry.lead_id]);
    entry.event_type = 'Site survey completed';
    entry.text = '';
    entry.metadata = { ...metadata, verdict: metadata.verdict || survey?.feasibility_verdict, capacity_kw: metadata.capacity_kw ?? survey?.proposed_capacity_kw, engineer_name: clean(metadata.engineer_name) || survey?.engineer_name, reason: metadata.reason || survey?.not_feasible_reason };
    entry.old_value = null; entry.new_value = null;
  }
  return entry;
}
module.exports = { present };
