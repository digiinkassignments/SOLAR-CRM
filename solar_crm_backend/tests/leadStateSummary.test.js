const test = require('node:test');
const assert = require('node:assert/strict');
const { summarize, localAt, canonical, validateChange } = require('../services/leadStateSummary');
const lead = { id: 1, status: 'Qualified', assigned_to_name: 'Sales', created_at: '2026-11-01' };
const survey = { id: 7, status: 'scheduled', scheduled_date: '2026-12-01', scheduled_time: '11:00', updated_at: '2026-11-20', engineer_name: 'Engineer' };
const quote = { id: 8, status: 'Sent', quotation_number: 'QUO-2026-8', created_at: '2026-11-21', total_amount: 300000 };

test('scheduled survey overrides stale Qualified badge, stepper and primary action together', () => {
  const result = summarize(lead, { surveys: [survey] });
  assert.equal(result.status, 'Site Survey Scheduled'); assert.equal(result.pipeline_index, 3);
  assert.equal(result.next_step_type, 'survey'); assert.equal(result.primary_action.label, 'Reschedule survey');
  assert.equal(result.next_step_at, '2026-12-01T11:00:00+05:30');
});
test('reschedule displays the most recently updated record', () => {
  const result = summarize(lead, { surveys: [survey, { ...survey, id: 9, updated_at: '2026-11-25', scheduled_date: '2026-12-02' }] });
  assert.equal(result.survey_id, 9); assert.match(result.next_step_at, /^2026-12-02/);
});
for (const status of ['Lost', 'On Hold', 'Invalid']) test(`${status} remains a side status and retains previous pipeline step`, () => {
  const result = summarize({ ...lead, status }, { surveys: [survey], history: [{ id: 1, action_type: 'Status Changed', old_value: 'Negotiation', new_value: status, remark: 'Customer decision', created_at: '2026-11-25' }] });
  assert.equal(result.status, status); assert.equal(result.pipeline_index, 6); assert.equal(result.next_survey, null);
});
test('manual backwards change with a reason overrides an older sent quotation', () => {
  const result = summarize({ ...lead, status: 'Contacted' }, { quotations: [quote], history: [{ id: 1, action_type: 'Status Changed', old_value: 'Quotation Sent', new_value: 'Contacted', remark: 'Requalifying', created_at: '2026-11-23' }] });
  assert.equal(result.status, 'Contacted'); assert.equal(result.pipeline_index, 1);
});
test('completed survey shows verdict and recommended capacity', () => {
  const result = summarize(lead, { surveys: [{ ...survey, status: 'completed', feasibility_verdict: 'Not feasible', proposed_capacity_kw: 3, completed_at: '2026-11-22' }] });
  assert.equal(result.status, 'Site Survey Done'); assert.equal(result.primary_action.type, 'quote');
  assert.equal(result.next_step.fields.find(field => field.label === 'Survey result').value, 'Not feasible');
});
test('quotation sent after survey supplies quotation details and follow-up primary', () => {
  const result = summarize(lead, { quotations: [quote], surveys: [{ ...survey, status: 'completed', completed_at: '2026-11-20' }], now: new Date('2026-11-24') });
  assert.equal(result.status, 'Quotation Sent'); assert.equal(result.primary_action.type, 'followup');
  assert.equal(result.next_step.fields.find(field => field.label === 'Days since sent').value, 3);
});
test('draft quotation cannot advance the pipeline', () => assert.equal(summarize(lead, { quotations: [{ ...quote, status: 'Draft' }] }).status, 'Qualified'));
test('project created by feasible survey does not mean Won', () => assert.equal(summarize(lead, { projects: [{ id: 1, customer_id: 2 }] }).status, 'Qualified'));
test('accepted quotation supplies Won and linked project action', () => {
  const result = summarize(lead, { quotations: [{ ...quote, status: 'Accepted' }], projects: [{ id: 2, customer_id: 3, project_uuid: 'PRJ-X' }] });
  assert.equal(result.status, 'Won'); assert.equal(result.primary_action.id, 'PRJ-X');
});
test('Won missing a project asks for linking instead of fabricating a link', () => {
  const result = summarize({ ...lead, status: 'Won' });
  assert.equal(result.primary_action.type, 'activity'); assert.equal(result.next_step.tone, 'warning');
});
test('negotiation retains advanced stage and latest follow-up', () => {
  const result = summarize({ ...lead, status: 'Negotiation', latest_followup_note: 'Discuss loan' }, { quotations: [quote] });
  assert.equal(result.status, 'Negotiation'); assert.equal(result.next_step.fields[0].value, 'Discuss loan');
});
test('new lead primary is call, with explicit owner and missing due warning', () => {
  const result = summarize({ ...lead, status: 'New Lead' });
  assert.equal(result.primary_action.type, 'call'); assert.equal(result.next_step.tone, 'warning');
});
test('legacy aliases are mapped while ambiguous statuses are reported', () => {
  assert.equal(canonical('Not Interested'), 'Lost'); assert.equal(canonical('Site Visit Scheduled'), 'Site Survey Scheduled');
  assert.match(summarize({ ...lead, status: 'Follow-up Pending' }).unmapped_reason, /No safe/);
  assert.match(summarize({ ...lead, status: 'SOLAR SETUP DONE' }).unmapped_reason, /requires/);
  assert.equal(summarize({ ...lead, status: 'SOLAR SETUP DONE' }, { projects: [{ id: 2, customer_id: 3 }] }).status, 'Won');
});
test('date and 12-hour slots become explicit India timestamps', () => {
  assert.equal(localAt('2026-12-01', '03:30 PM'), '2026-12-01T15:30:00+05:30');
  assert.equal(localAt('2026-12-01', '12:00 AM'), '2026-12-01T00:00:00+05:30');
});
test('unknown legacy project status is reported instead of silently moved backwards', () => {
  const result = summarize({ ...lead, status: 'Project In Progress' }, { surveys: [{ ...survey, status: 'completed' }] });
  assert.equal(result.status, 'Project In Progress'); assert.match(result.unmapped_reason, /No safe/);
});
test('scheduled status without a survey is reported for manual repair', () => {
  const result = summarize({ ...lead, status: 'Site Survey Scheduled' });
  assert.match(result.unmapped_reason, /no survey record/); assert.equal(result.next_step.label, 'No next step set');
});
test('status API rejects contradictory survey stages even with optional reasons', async () => {
  const db = { query: async sql => [sql.includes('FROM site_surveys') ? [{ ...survey, lead_id: 1 }] : []] };
  await assert.rejects(validateChange(db, lead, 'Contacted', ''), error => error.status === 409);
  await assert.rejects(validateChange(db, lead, 'Contacted', 'Requalify'), error => error.status === 409);
  assert.equal(await validateChange(db, lead, 'On Hold', 'Customer asked to wait'), 'On Hold');
});
test('Won requires linked customer and project, backwards status with a reason is permitted', async () => {
  const db = { query: async () => [[]] };
  await assert.rejects(validateChange(db, lead, 'Won', 'Confirmed'), error => error.status === 409);
  assert.equal(await validateChange(db, { ...lead, status: 'Negotiation' }, 'Contacted', 'Requalify requirement'), 'Contacted');
  assert.equal(await validateChange(db, { ...lead, status: 'Negotiation' }, 'Contacted', ''), 'Contacted');
  assert.equal(await validateChange(db, lead, 'Lost', ''), 'Lost');
  await assert.rejects(validateChange(db, lead, 'Site Survey Scheduled', 'Schedule'), error => error.status === 409);
});

for (const status of ['Quotation Sent', 'Negotiation', 'Won']) {
  test(`${status} retains sales stage with a later booked or completed survey`, () => {
    for (const surveyStatus of ['scheduled', 'completed']) {
      const result = summarize({ ...lead, status }, { surveys: [{ ...survey, status: surveyStatus, completed_at: '2026-12-02', feasibility_verdict: 'Feasible' }], quotations: [quote] });
      assert.equal(result.status, status);
      assert.equal(result.latest_survey.status, surveyStatus);
      assert.equal(result.next_survey?.id || null, surveyStatus === 'scheduled' ? survey.id : null);
    }
  });
}
test('accepted quotation retains Won while a later survey is booked', () => {
  const result = summarize(lead, { surveys: [survey], quotations: [{ ...quote, status: 'Accepted' }] });
  assert.equal(result.status, 'Won'); assert.equal(result.next_survey.id, survey.id);
});
