const PIPELINE = ['New Lead', 'Contacted', 'Qualified', 'Site Survey Scheduled', 'Site Survey Done', 'Quotation Sent', 'Negotiation', 'Won'];
const SIDE = ['On Hold', 'Lost', 'Invalid'];
const ALIASES = { 'Site Visit Scheduled': 'Site Survey Scheduled', 'Survey Completed': 'Site Survey Done', 'Survey Done': 'Site Survey Done', 'Not Interested': 'Lost' };

function normalize(value) {
  const text = String(value || '').trim();
  return [...PIPELINE, ...SIDE, ...Object.keys(ALIASES)].find(item => item.toLowerCase() === text.toLowerCase()) || text;
}
function canonical(value) { const name = normalize(value); return ALIASES[name] || name; }
function epoch(value) { return value ? new Date(value).getTime() || 0 : 0; }
function dateOnly(value) {
  if (!value) return null;
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}
function localAt(date, time) {
  const day = dateOnly(date);
  if (!day) return null;
  const slot = String(time || '').match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!slot) return day;
  let hour = Number(slot[1]);
  if (slot[3]) hour = hour % 12 + (/pm/i.test(slot[3]) ? 12 : 0);
  return `${day}T${String(hour).padStart(2, '0')}:${slot[2]}:00+05:30`;
}

function summarize(lead, { surveys = [], quotations = [], projects = [], history = [], now = new Date() } = {}) {
  const stored = canonical(lead.status);
  const orderedHistory = [...history].sort((a, b) => epoch(b.created_at) - epoch(a.created_at) || b.id - a.id);
  const survey = [...surveys].sort((a, b) => epoch(b.updated_at || b.created_at) - epoch(a.updated_at || a.created_at) || b.id - a.id)[0] || null;
  const quote = [...quotations].filter(q => ['sent', 'accepted', 'rejected', 'expired'].includes(String(q.status).toLowerCase())).sort((a, b) => epoch(b.created_at) - epoch(a.created_at) || b.id - a.id)[0] || null;
  const quoteStatus = String(quote?.status || '').toLowerCase();
  const project = [...projects].sort((a, b) => b.id - a.id)[0] || null;
  const customerId = lead.customer_id || project?.customer_id || null;
  let status = stored;
  let source = 'lead';
  let unmapped = null;
  if (/^solar setup done$/i.test(stored)) {
    if (project && customerId) { status = 'Won'; source = 'legacy_verified_project'; }
    else unmapped = 'SOLAR SETUP DONE requires a linked customer and project before mapping to Won.';
  }
  if (PIPELINE.includes(status) && status !== 'Won') {
    if (quoteStatus === 'accepted') { status = 'Won'; source = 'accepted_quotation'; }
    else if (survey?.status === 'scheduled') { status = 'Site Survey Scheduled'; source = 'scheduled_survey'; }
    else {
      const transition = orderedHistory.find(item => ['Status Changed', 'Lead Closed', 'Lead Reopened', 'Survey Cancelled'].includes(item.action_type) && canonical(item.new_value) === stored && String(item.remark || '').trim());
      const manualOverride = transition && epoch(transition.created_at) > Math.max(epoch(quote?.created_at), epoch(survey?.completed_at));
      if (!manualOverride && quote && ['sent', 'rejected', 'expired'].includes(quoteStatus) && epoch(quote.created_at) >= epoch(survey?.completed_at) && stored !== 'Negotiation') {
        status = quoteStatus === 'sent' ? 'Quotation Sent' : stored;
        source = quoteStatus === 'sent' ? 'sent_quotation' : 'lead';
      } else if (!manualOverride && survey?.status === 'completed' && !['Quotation Sent', 'Negotiation'].includes(stored)) {
        status = 'Site Survey Done'; source = 'completed_survey';
      }
      if (status === 'Site Survey Scheduled' && survey?.status === 'cancelled') { status = 'Qualified'; source = 'cancelled_survey'; }
    }
  }
  if (status === 'Site Survey Scheduled' && !survey) unmapped = 'Scheduled status has no survey record; manual review required.';
  if (![...PIPELINE, ...SIDE].includes(status)) unmapped ||= `No safe automatic mapping for status: ${lead.status}`;

  let pipelineStatus = PIPELINE.includes(status) ? status : null;
  if (SIDE.includes(status)) {
    const closure = orderedHistory.find(item => canonical(item.new_value) === status && PIPELINE.includes(canonical(item.old_value)));
    pipelineStatus = closure ? canonical(closure.old_value) : null;
    if (!pipelineStatus) {
      const previous = orderedHistory.find(item => PIPELINE.includes(canonical(item.new_value)));
      pipelineStatus = previous ? canonical(previous.new_value) : null;
    }
    // Resource evidence can retain a known step when a legacy closure has no log.
    if (!pipelineStatus && quote) pipelineStatus = 'Quotation Sent';
    if (!pipelineStatus && survey) pipelineStatus = survey.status === 'completed' ? 'Site Survey Done' : survey.status === 'scheduled' ? 'Site Survey Scheduled' : null;
  }
  const followupAt = localAt(lead.next_follow_up_date || lead.follow_up_date, lead.next_follow_up_time);
  const next = { type: null, label: 'No next step set', at: null, owner: lead.assigned_to_name || null, fields: [], tone: 'warning' };
  let primary = { type: 'activity', label: 'View activity' };
  const field = (label, value) => ({ label, value: value == null || value === '' ? 'Not recorded' : value });
  if (status === 'New Lead') {
    Object.assign(next, { type: 'call', label: 'First call', at: followupAt, tone: followupAt ? 'normal' : 'warning', fields: [field('Owner', lead.assigned_to_name || 'Unassigned')] });
    primary = { type: 'call', label: 'Call now' };
  } else if (['Contacted', 'Qualified'].includes(status)) {
    Object.assign(next, { type: followupAt ? 'followup' : 'survey', label: followupAt ? (lead.next_action || 'Follow up') : 'Schedule survey or follow up', at: followupAt, fields: [field('Owner', lead.assigned_to_name || 'Unassigned')] });
    primary = { type: 'survey', label: 'Schedule survey' };
  } else if (status === 'Site Survey Scheduled' && survey?.status === 'scheduled') {
    Object.assign(next, { type: 'survey', label: 'Site survey', at: localAt(survey.scheduled_date, survey.scheduled_time), tone: 'normal', fields: [field('Engineer', survey.engineer_name || 'Unassigned'), field('Scheduled by', survey.scheduled_by_name), field('Scheduled on', survey.created_at), field('Instructions', survey.site_notes || 'No instructions recorded')] });
    primary = { type: 'survey', label: 'Reschedule survey' };
  } else if (status === 'Site Survey Done') {
    Object.assign(next, { type: 'quotation', label: 'Send quotation', at: followupAt, tone: 'normal', fields: [field('Survey result', survey?.feasibility_verdict), field('Recommended capacity (kW)', survey?.proposed_capacity_kw)] });
    primary = { type: 'quote', label: 'Create quote' };
  } else if (status === 'Quotation Sent') {
    Object.assign(next, { type: 'followup', label: 'Follow up on quotation', at: followupAt, fields: [field('Quotation', quote?.quotation_number), field('Amount', quote ? `INR ${Number(quote.net_payable_amount || quote.total_amount || 0).toLocaleString('en-IN')}` : null), field('Sent on', quote?.created_at), field('Valid until', quote?.valid_until), field('Days since sent', quote ? Math.max(0, Math.floor((epoch(now) - epoch(quote.created_at)) / 86400000)) : null)] });
    primary = { type: 'followup', label: 'Log follow-up' };
  } else if (status === 'Negotiation') {
    Object.assign(next, { type: 'followup', label: lead.next_action || 'Follow up on discussion', at: followupAt, fields: [field('Latest follow-up', lead.latest_followup_note), field('Quote amount', lead.quotation_amount ? `INR ${Number(lead.quotation_amount).toLocaleString('en-IN')}` : null)] });
    primary = { type: 'followup', label: 'Log follow-up' };
  } else if (status === 'Won') {
    Object.assign(next, { type: 'handover', label: project ? 'Open linked project' : 'Link customer / project', tone: project ? 'normal' : 'warning', fields: [field('Customer reference', customerId), field('Project', project?.project_number)] });
    primary = project ? { type: 'project', label: 'Open project', id: project.project_uuid || project.id } : { type: 'activity', label: 'View activity' };
  } else if (status === 'Lost' || status === 'Invalid') {
    const closed = orderedHistory.find(item => canonical(item.new_value) === status);
    Object.assign(next, { type: 'reopen', label: 'Reopen lead', fields: [field('Reason', closed?.remark || lead.lost_reason), field('Closed on', lead.closed_at || closed?.created_at)] });
    primary = { type: 'reopen', label: 'Review / reopen' };
  } else if (status === 'On Hold') {
    Object.assign(next, { type: 'followup', label: 'Revisit lead', at: followupAt, fields: [field('Revisit date', followupAt)] });
    primary = { type: 'followup', label: 'Log follow-up' };
  }
  return {
    stored_status: lead.status, status, status_source: source,
    pipeline_status: pipelineStatus, pipeline_index: pipelineStatus ? PIPELINE.indexOf(pipelineStatus) : null,
    next_step: next, next_step_type: next.type, next_step_at: next.at, next_step_owner: next.owner,
    primary_action: primary, survey_id: survey?.id || null, next_survey: status === 'Site Survey Scheduled' ? survey : null,
    survey_engineer_id: survey?.assigned_engineer_id || null,
    survey_at: survey ? localAt(survey.scheduled_date, survey.scheduled_time) : null,
    survey_slot: survey?.scheduled_time || null, scheduled_by: survey?.scheduled_by_name || null,
    customer_id: customerId, linked_project: project, linked_quotation: quote,
    effective_next_follow_up_date: lead.next_follow_up_date || lead.follow_up_date || (status === 'Site Survey Scheduled' ? survey?.scheduled_date : null) || null,
    unmapped_reason: unmapped,
  };
}

async function load(db, leads) {
  if (!leads.length) return new Map();
  const ids = leads.map(item => item.id);
  const marks = ids.map(() => '?').join(',');
  const [surveys] = await db.query(`SELECT s.id,s.lead_id,s.status,s.scheduled_date,s.scheduled_time,s.site_notes,s.created_at,s.updated_at,s.completed_at,s.feasibility_verdict,s.proposed_capacity_kw,s.assigned_engineer_id,u.full_name AS engineer_name,c.full_name AS scheduled_by_name FROM site_surveys s LEFT JOIN users u ON u.id=s.assigned_engineer_id LEFT JOIN users c ON c.id=s.created_by WHERE s.lead_id IN (${marks}) ORDER BY s.updated_at DESC,s.id DESC`, ids);
  const [quotations] = await db.query(`SELECT id,lead_id,quotation_number,status,total_amount,net_payable_amount,created_at,valid_until FROM quotations WHERE lead_id IN (${marks}) ORDER BY created_at DESC,id DESC`, ids);
  const [projects] = await db.query(`SELECT id,lead_id,project_uuid,project_number,customer_id FROM projects WHERE is_deleted=0 AND lead_id IN (${marks}) ORDER BY id DESC`, ids);
  const [history] = await db.query(`SELECT id,lead_id,action_type,old_value,new_value,remark,created_at FROM lead_activity_logs WHERE is_deleted=0 AND lead_id IN (${marks}) AND action_type IN ('Status Changed','Lead Closed','Lead Reopened','Survey Cancelled','Status Reconciled') ORDER BY created_at DESC,id DESC`, ids);
  const grouped = source => {
    const map = new Map();
    for (const item of source) { const key = Number(item.lead_id); if (!map.has(key)) map.set(key, []); map.get(key).push(item); }
    return map;
  };
  const groups = [surveys, quotations, projects, history].map(grouped);
  return new Map(leads.map(lead => [Number(lead.id), summarize(lead, { surveys: groups[0].get(Number(lead.id)), quotations: groups[1].get(Number(lead.id)), projects: groups[2].get(Number(lead.id)), history: groups[3].get(Number(lead.id)) })]));
}
async function validateChange(db, lead, requested, reason) {
  const target = canonical(requested);
  const fail = message => { throw Object.assign(new Error(message), { status: 409 }); };
  if (![...PIPELINE, ...SIDE].includes(target)) fail('Choose a supported pipeline status.');
  if (target !== canonical(lead.status)) {
    const current = canonical(lead.status);
    const fromIndex = PIPELINE.indexOf(current);
    const toIndex = PIPELINE.indexOf(target);
    const movingBack = fromIndex >= 0 && toIndex >= 0 && toIndex < fromIndex;
    const requiresReason = movingBack || SIDE.includes(target);
    if (requiresReason && !String(reason || '').trim()) fail('Enter a reason for this status change.');
  }
  const state = (await load(db, [lead])).get(Number(lead.id));
  if (state.next_survey?.status === 'scheduled' && ![...SIDE, 'Site Survey Scheduled'].includes(target)) fail('A survey is booked. Complete or cancel the survey before changing this pipeline stage.');
  if (target === 'Site Survey Scheduled' && !state.next_survey) fail('Schedule a site survey to enter this stage.');
  if (target === 'Site Survey Done' && state.status_source !== 'completed_survey' && !['Site Survey Done', 'Quotation Sent', 'Negotiation', 'Won'].includes(state.pipeline_status)) fail('Complete the site survey before using Survey Done.');
  if (target === 'Won' && (!state.customer_id || !state.linked_project)) fail('Link the confirmed customer and project before marking the lead Won.');
  return target;
}
module.exports = { PIPELINE, SIDE, canonical, localAt, summarize, load, validateChange };
