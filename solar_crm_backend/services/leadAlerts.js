const { localAt } = require('./leadStateSummary');
const DEFAULTS = { new_contact_days: 2, other_contact_days: 7, quote_idle_days: 7, survey_warning_hours: 24 };
const ready = new WeakMap();
async function ensure(db) {
  if (!ready.has(db)) ready.set(db, db.query(`CREATE TABLE IF NOT EXISTS crm_lead_alert_settings (
    id TINYINT PRIMARY KEY, new_contact_days INT NOT NULL DEFAULT 2,
    other_contact_days INT NOT NULL DEFAULT 7, quote_idle_days INT NOT NULL DEFAULT 7,
    survey_warning_hours INT NOT NULL DEFAULT 24)`)
    .then(() => db.query('INSERT IGNORE INTO crm_lead_alert_settings (id) VALUES (1)'))
    .catch(error => { ready.delete(db); throw error; }));
  await ready.get(db);
}
async function preferences(db) {
  await ensure(db);
  const [rows] = await db.query('SELECT * FROM crm_lead_alert_settings WHERE id=1');
  return { ...DEFAULTS, ...rows[0], timezone: 'Asia/Kolkata' };
}
function day(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0,10);
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year:'numeric',month:'2-digit',day:'2-digit' }).formatToParts(new Date(value));
  return ['year','month','day'].map(key => parts.find(p => p.type===key).value).join('-');
}
// MySQL DATETIME values are tenant-local wall times; offset-bearing API values remain instants.
function instant(value) {
  if (!value) return NaN;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(value) && !/(Z|[+-]\d{2}:?\d{2})$/.test(value)) value = value.replace(' ','T') + '+05:30';
  return new Date(value).getTime();
}
function summarize(row, config, contactAt, now = new Date()) {
  const alerts = [];
  const add = (code,label,severity,priority) => alerts.push({code,label,severity,priority});
  const open = !['Won','Lost','Invalid','On Hold'].includes(row.status);
  const today = day(now);
  const followup = localAt(row.next_follow_up_date || row.follow_up_date, row.next_follow_up_time);
  row.next_follow_up_at = followup;
  if (open) {
    if (followup && (day(followup)<today || (followup.includes('T') && instant(followup)<now.getTime()))) add('followup_overdue','Follow-up overdue','error',10);
    else if (followup && day(followup)===today) add('followup_today','Follow-up due today','warning',50);
    if (row.next_survey?.status==='scheduled' && row.survey_at) {
      const hours = (instant(row.survey_at)-now.getTime())/3600000;
      if (hours<0) add('survey_overdue','Survey not marked done','error',20);
      else if (hours<=config.survey_warning_hours) add('survey_soon',`Survey within ${config.survey_warning_hours} hours`,'warning',60);
    }
    const days = row.status==='New Lead' ? config.new_contact_days : config.other_contact_days;
    const lastContact = instant(contactAt || row.created_at);
    if (Number.isFinite(lastContact) && now.getTime()-lastContact >= days*86400000) add('no_contact',`No contact for ${days} days`,'error',30);
    if (!row.assigned_to) add('unassigned','Unassigned','error',40);
    if (!followup) add('no_followup','No follow-up scheduled','warning',70);
    if (row.status==='Quotation Sent') {
      const last = instant(row.latest_activity_at || row.linked_quotation?.created_at || row.created_at);
      if (Number.isFinite(last) && now.getTime()-last >= config.quote_idle_days*86400000) add('quote_idle',`Quote idle for ${config.quote_idle_days} days`,'warning',80);
    }
  }
  if (row.possible_duplicate) add('duplicate','Possible duplicate','warning',90);
  alerts.sort((a,b)=>a.priority-b.priority);
  row.alert_codes = alerts.map(a=>a.code);
  row.alert_count = alerts.length;
  row.alert_flags = alerts.slice(0,3);
  row.summary_timezone = 'Asia/Kolkata';
}
async function decorate(db, rows, config, now = new Date()) {
  if (!rows.length) return;
  config = config || await preferences(db);
  await require('./salesWorkflow').ensure(db);
  const [contacts] = await db.query(`SELECT lead_id, MAX(created_at) AS contacted_at FROM lead_followups
    WHERE lead_id IN (${rows.map(()=>'?').join(',')})
    AND (call_outcome IN ('Connected','Meeting completed') OR
      ((call_outcome IS NULL OR call_outcome='') AND LOWER(followup_type) IN ('call','phone call','meeting','whatsapp')))
    GROUP BY lead_id`, rows.map(row=>row.id));
  const byLead = new Map(contacts.map(item=>[Number(item.lead_id),item.contacted_at]));
  rows.forEach(row=>summarize(row,config,byLead.get(Number(row.id)),now));
}
module.exports = { DEFAULTS, preferences, decorate, summarize, instant };
