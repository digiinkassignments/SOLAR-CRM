const test = require('node:test');
const assert = require('node:assert/strict');
const { decorate } = require('../services/leadCardActivity');
test('card uses shared activity and survey fallback without overwriting an explicit follow-up', async () => {
  const db = { getConnection: async () => ({ beginTransaction: async () => {}, query: async () => [[]], commit: async () => {}, release: () => {} }), query: async (sql, ids) => {
    if (sql.startsWith('SELECT a.lead_id')) { assert.deepEqual(ids, [1, 2, 3]); return [[{ lead_id: 1, activity_count: 4, actor_name: 'Manager' }]]; }
    if (sql.startsWith('SELECT s.id')) return [[{ id: 1, lead_id: 1, status: 'scheduled', scheduled_date: '2026-12-01' }, { id: 2, lead_id: 2, status: 'scheduled', scheduled_date: '2026-12-02' }]];
    return [[]];
  } };
  const rows = [{ id: 1, status: 'Qualified' }, { id: 2, status: 'Qualified', next_follow_up_date: '2026-12-03' }, { id: 3, status: 'New Lead' }];
  await decorate(db, rows, 3);
  assert.equal(rows[0].activity_count, 4);
  assert.equal(rows[0].effective_next_follow_up_date, '2026-12-01');
  assert.equal(rows[1].effective_next_follow_up_date, '2026-12-03');
  assert.equal(rows[2].activity_count, 0); assert.equal(rows[2].next_survey, null);
});
test('restricted roles receive no commercial card activity', async () => {
  await decorate({ query: () => { throw new Error('Unexpected query'); } }, [{ id: 1 }], 4);
});
