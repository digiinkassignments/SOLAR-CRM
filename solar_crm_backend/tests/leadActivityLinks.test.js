const test = require('node:test');
const assert = require('node:assert/strict');
const { resolve } = require('../services/leadActivityLinks');

test('legacy quotation resolves exact reference within its own lead', async () => {
  const db = { query: async (sql, args) => {
    assert.match(sql, /WHERE lead_id=\? AND quotation_number=\?/);
    assert.deepEqual(args, [7, 'QUO-2026-1003']); return [[{ id: 19 }]];
  } };
  const result = await resolve(db, { lead_id: 7, action_type: 'Quotation Sent', new_value: 'QUO-2026-1003' });
  assert.equal(result.related_id, 19); assert.equal(result.related_type, 'quotation');
});
test('missing, ambiguous, cross-lead and unmatched references remain unlinked', async () => {
  const noQuery = { query: () => { throw new Error('Should not infer a record'); } };
  for (const entry of [
    { action_type: 'Project Created', text: 'Project created' },
    { action_type: 'Quotation Sent', text: 'QUO-2026-1 and QUO-2026-2' },
    { action_type: 'Survey Completed', text: 'Survey done' },
  ]) assert.equal((await resolve(noQuery, entry)).related_id, undefined);
  for (const rows of [[], [{ id: 1 }, { id: 2 }]]) {
    const result = await resolve({ query: async () => [rows] }, { lead_id: 7, action_type: 'Project Created', text: 'PROJ-2026-1' });
    assert.equal(result.related_id, undefined);
  }
});
test('explicit survey metadata is verified against the lead', async () => {
  const result = await resolve({ query: async (sql, args) => { assert.deepEqual(args, [7, 8]); return [[{ id: 8 }]]; } }, { lead_id: 7, action_type: 'Survey Completed', metadata: { survey_id: 8 } });
  assert.equal(result.related_type, 'survey'); assert.equal(result.related_id, 8);
});
