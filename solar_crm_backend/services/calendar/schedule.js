const core = require('./core');
async function optional(db, sql, params) {
  try {
    return (await db.query(sql, params))[0];
  } catch (e) {
    if (e.code === 'ER_NO_SUCH_TABLE') return [];
    throw e;
  }
}
async function schedule(db, actor, selected, from, to) {
  if (
    !core.date(from) ||
    !core.date(to) ||
    Date.parse(to) <= Date.parse(from) ||
    Date.parse(to) - Date.parse(from) > 62 * 86400000
  )
    core.fail('Choose a date range of up to 62 days.');
  const start = core.instant(from, '00:00:00'),
    end = core.instant(to, '00:00:00');
  const [meetings] = await db.query(
    `SELECT e.*,u.full_name AS organizer_name FROM crm_calendar_events e JOIN crm_calendar_guests g ON g.event_id=e.id LEFT JOIN users u ON u.id=e.organizer_id WHERE g.user_id=? AND e.status='scheduled' AND e.start_ms<? AND e.end_ms>? ORDER BY e.start_ms LIMIT 2001`,
    [selected, end, start]
  );
  // Admin's own calendar includes company follow-ups; employee selection remains specific.
  const companyView = Number(actor.role_id) === 1 && Number(selected) === Number(actor.id);
  const ownerScope = companyView ? '1=1' : 'l.assigned_to=?';
  const ownerParams = companyView ? [] : [selected];
  const [pending] = await db.query(
    `SELECT l.id,l.customer_name,l.next_action,l.remark,f.note AS followup_note,DATE_FORMAT(l.next_follow_up_date,'%Y-%m-%d') AS due_date,TIME_FORMAT(l.next_follow_up_time,'%H:%i:%s') AS due_time,COALESCE(f.created_by,l.created_by) AS created_by,u.full_name AS created_by_name FROM leads l LEFT JOIN lead_followups f ON f.id=(SELECT MAX(cf.id) FROM lead_followups cf WHERE cf.lead_id=l.id AND cf.follow_up_date=l.next_follow_up_date AND (cf.next_follow_up_time=l.next_follow_up_time OR cf.next_follow_up_time IS NULL)) LEFT JOIN users u ON u.id=COALESCE(f.created_by,l.created_by) WHERE l.is_deleted=0 AND ${ownerScope} AND l.status NOT IN ('Won','Lost','Invalid','Not Interested') AND l.next_follow_up_date>=? AND l.next_follow_up_date<? ORDER BY l.next_follow_up_date,l.next_follow_up_time LIMIT 2001`,
    [...ownerParams, from, to]
  );
  const [completed] = await db.query(
    `SELECT f.id,f.lead_id,l.customer_name,f.note,DATE_FORMAT(f.follow_up_date,'%Y-%m-%d') AS due_date,TIME_FORMAT(f.next_follow_up_time,'%H:%i:%s') AS due_time,f.created_by,u.full_name AS created_by_name,f.calendar_completed_ms FROM lead_followups f JOIN leads l ON l.id=f.lead_id AND l.is_deleted=0 LEFT JOIN users u ON u.id=f.created_by WHERE ${ownerScope} AND f.calendar_status='Completed' AND f.follow_up_date>=? AND f.follow_up_date<? ORDER BY f.follow_up_date LIMIT 2001`,
    [...ownerParams, from, to]
  );
  const tasks = [1, 2, 4].includes(Number(actor.role_id))
    ? await optional(
        db,
        `SELECT t.*,DATE_FORMAT(t.due_date,'%Y-%m-%d') AS day,TIME_FORMAT(t.due_time,'%H:%i:%s') AS time,p.is_deleted AS project_deleted,s.lead_id AS survey_lead_id,l.is_deleted AS survey_lead_deleted FROM crm_field_tasks t LEFT JOIN projects p ON t.resource_type='project' AND p.id=t.resource_id LEFT JOIN site_surveys s ON t.resource_type='survey' AND s.id=t.resource_id LEFT JOIN leads l ON l.id=s.lead_id WHERE t.assigned_to=? AND t.status<>'Cancelled' AND t.due_date>=? AND t.due_date<? AND ((t.resource_type='project' AND p.is_deleted=0) OR (t.resource_type='survey' AND l.is_deleted=0)) ORDER BY t.due_date,t.due_time LIMIT 2001`,
        [selected, from, to]
      )
    : [];
  const canComplete = [1, 2, 3].includes(Number(actor.role_id));
  const followups = [
    ...pending.map((l) => {
      const at = core.instant(l.due_date, l.due_time);
      return {
        id: 'followup:' + l.id,
        kind: 'followup',
        source_id: l.id,
        lead_id: l.id,
        title: l.customer_name,
        start: new Date(at).toISOString(),
        end: new Date(at + 1800000).toISOString(),
        status: 'Pending',
        note: l.followup_note || l.next_action || l.remark || '',
        created_by_name: l.created_by_name,
        can_complete: canComplete,
        scheduled_at: at,
        time_unspecified: !core.validTime(l.due_time),
      };
    }),
    ...completed.map((f) => {
      const at = core.instant(f.due_date, f.due_time);
      return {
        id: 'completed:' + f.id,
        kind: 'followup',
        source_id: f.id,
        lead_id: f.lead_id,
        title: f.customer_name,
        start: new Date(at).toISOString(),
        end: new Date(at + 1800000).toISOString(),
        status: 'Completed',
        note: f.note,
        created_by_name: f.created_by_name,
        completed_at: new Date(Number(f.calendar_completed_ms)).toISOString(),
        can_complete: false,
        time_unspecified: !core.validTime(f.due_time),
      };
    }),
  ];
  return {
    items: [
      ...meetings.slice(0, 2000).map((m) => ({
        ...core.present(m),
        can_edit: Number(actor.role_id) === 1 || Number(m.organizer_id) === Number(actor.id),
      })),
      ...followups.slice(0, 2000),
      ...tasks.slice(0, 2000).map((t) => {
        const at = core.instant(t.day, t.time);
        return {
          ...t,
          id: 'task:' + t.id,
          source_id: t.id,
          kind: 'task',
          time_unspecified: !core.validTime(t.time),
          title: t.title,
          start: new Date(at).toISOString(),
          end: new Date(at + 1800000).toISOString(),
        };
      }),
    ].sort((a, b) => Date.parse(a.start) - Date.parse(b.start)),
    truncated: [meetings, pending, completed, tasks].some((a) => a.length > 2000),
  };
}
async function complete(db, actor, leadId, scheduledAt) {
  if (![1, 2, 3].includes(Number(actor.role_id)))
    core.fail('You cannot complete lead follow-ups.', 403);
  const [scope, params] = core.entityScope(actor, 'l', 'lead');
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [[lead]] = await c.query(
      `SELECT l.*,DATE_FORMAT(l.next_follow_up_date,'%Y-%m-%d') AS day,TIME_FORMAT(l.next_follow_up_time,'%H:%i:%s') AS time FROM leads l WHERE l.id=? AND l.is_deleted=0 AND ${scope} FOR UPDATE`,
      [leadId, ...params]
    );
    if (!lead) core.fail('Follow-up not found.', 404);
    if (['Won', 'Lost', 'Invalid', 'Not Interested'].includes(lead.status))
      core.fail('This lead no longer has an active follow-up.', 409);
    if (!lead.day || core.instant(lead.day, lead.time) !== Number(scheduledAt))
      core.fail('This follow-up was rescheduled or completed. Refresh the calendar.', 409);
    const [[original]] = await c.query(
      'SELECT id,calendar_status FROM lead_followups WHERE lead_id=? AND follow_up_date=? AND (next_follow_up_time=? OR next_follow_up_time IS NULL) ORDER BY id DESC LIMIT 1 FOR UPDATE',
      [leadId, lead.day, lead.time || '10:00:00']
    );
    if (original && original.calendar_status !== 'Completed')
      await c.query(
        "UPDATE lead_followups SET calendar_status='Completed',calendar_completed_ms=?,calendar_completed_by=?,next_follow_up_time=? WHERE id=?",
        [Date.now(), actor.id, lead.time || null, original.id]
      );
    else
      await c.query(
        "INSERT INTO lead_followups(lead_id,note,followup_type,follow_up_date,next_follow_up_time,created_by,calendar_status,calendar_completed_ms,calendar_completed_by) VALUES (?,?,'Call',?,?,?,'Completed',?,?)",
        [
          leadId,
          lead.next_action || 'Scheduled follow-up completed',
          lead.day,
          lead.time || null,
          actor.id,
          Date.now(),
          actor.id,
        ]
      );
    await c.query(
      'UPDATE leads SET next_follow_up_date=NULL,next_follow_up_time=NULL,next_action=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=?',
      [leadId]
    );
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
module.exports = { schedule, complete };
