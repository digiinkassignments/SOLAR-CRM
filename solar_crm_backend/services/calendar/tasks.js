const core = require('./core');
const ready = new WeakSet();
async function ensure(db) {
  if (ready.has(db)) return;
  const [cols] = await db.query("SHOW COLUMNS FROM crm_field_tasks LIKE 'calendar_checklist'");
  if (!cols.length)
    try {
      await db.query('ALTER TABLE crm_field_tasks ADD COLUMN calendar_checklist LONGTEXT NULL');
    } catch (e) {
      if (e.code !== 'ER_DUP_FIELDNAME') throw e;
    }
  ready.add(db);
}
async function get(db, actor, id, lock = false) {
  if (![1, 2, 4].includes(Number(actor.role_id))) core.fail('Task not found.', 404);
  const [[task]] = await db.query(
    `SELECT t.*,DATE_FORMAT(t.due_date,'%Y-%m-%d') AS due_date,u.full_name AS assigned_to_name,c.full_name AS created_by_name,s.lead_id AS survey_lead_id FROM crm_field_tasks t LEFT JOIN users u ON u.id=t.assigned_to LEFT JOIN users c ON c.id=t.created_by LEFT JOIN projects p ON t.resource_type='project' AND p.id=t.resource_id LEFT JOIN site_surveys s ON t.resource_type='survey' AND s.id=t.resource_id LEFT JOIN leads l ON l.id=s.lead_id WHERE t.id=? AND (?=1 OR t.assigned_to=?) AND ((t.resource_type='project' AND p.is_deleted=0) OR (t.resource_type='survey' AND l.is_deleted=0))${lock ? ' FOR UPDATE' : ''}`,
    [id, Number(actor.role_id), actor.id]
  );
  if (!task) core.fail('Task not found.', 404);
  let checklist = [];
  try {
    checklist = JSON.parse(task.calendar_checklist || '[]');
  } catch {}
  return {
    ...task,
    checklist,
    can_edit:
      [1, 2, 4].includes(Number(actor.role_id)) &&
      !(Number(actor.role_id) === 4 && ['Completed', 'Cancelled'].includes(task.status)),
  };
}
async function save(db, actor, id, input) {
  const rows = input.checklist;
  if (
    !Array.isArray(rows) ||
    rows.length > 50 ||
    rows.some(
      (r) =>
        typeof r.label !== 'string' ||
        !r.label.trim() ||
        r.label.length > 180 ||
        typeof r.done !== 'boolean'
    )
  )
    core.fail('Use up to 50 checklist items, each with a title and checked state.');
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const task = await get(c, actor, id, true);
    if (Number(input.version) !== Number(task.version))
      core.fail('Task changed. Refresh before saving.', 409);
    if (['Completed', 'Cancelled'].includes(task.status) && Number(actor.role_id) !== 1)
      core.fail('This task is closed.', 409);
    await c.query('UPDATE crm_field_tasks SET calendar_checklist=?,version=version+1 WHERE id=?', [
      JSON.stringify(rows.map((r) => ({ label: r.label.trim(), done: r.done }))),
      id,
    ]);
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
module.exports = { ensure, get, save };
