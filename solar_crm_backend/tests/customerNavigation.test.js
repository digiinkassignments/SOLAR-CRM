const test = require('node:test');
const assert = require('node:assert/strict');
const opening = require('../services/customerOpening');
const ledger = require('../services/customerLedger');
opening.records = async () => [];
ledger.getMany = async () => new Map();
const model = require('../models/customerModel');
async function query(filters) {
  let captured;
  const db = { query: async (sql, params) => { if (sql.includes('AS assigned_to_name')) captured = { sql, params }; return [[]]; } };
  await model.getCustomers({ directory: true, user_id: 17, ...filters }, db);
  assert.equal((captured.sql.match(/\?/g) || []).length, captured.params.length);
  return captured;
}
test('Admin My Customers includes own and unassigned; All has no ownership filter', async () => {
  const mine = await query({ role_id: 1, workspace_scope: 'mine' });
  assert.match(mine.sql, /AND \(c.assigned_to=\? OR c.assigned_to IS NULL\)/);
  assert.deepEqual(mine.params, [17]);
  assert.deepEqual((await query({ role_id: 1, workspace_scope: 'all' })).params, []);
});
test('Sales cannot widen directory access with all scope or customer type', async () => {
  const result = await query({ role_id: 3, workspace_scope: 'all', requirement: 'Commercial' });
  assert.match(result.sql, /AND c.assigned_to = \?/);
  assert.doesNotMatch(result.sql, /OR c\.created_by\s*=/);
  assert.deepEqual(result.params, [17, 'Commercial']);
});
test('Manager categories retain team access while My Customers narrows to self', async () => {
  const category = await query({ role_id: 2, requirement: 'Industrial' });
  assert.match(category.sql, /manager_id=\?/);
  assert.deepEqual(category.params, [17, 17, 17, 'Industrial']);
  assert.deepEqual((await query({ role_id: 2, workspace_scope: 'mine' })).params, [17,17,17,17]);
});
