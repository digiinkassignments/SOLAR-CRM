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
test('Manager directory is company-wide across categories; explicit My Customers remains filtered', async () => {
  const category = await query({ role_id: 2, requirement: 'Industrial' });
  assert.doesNotMatch(category.sql, /manager_id|AND c.assigned_to/);
  assert.deepEqual(category.params, ['Industrial']);
  assert.deepEqual((await query({ role_id: 2, workspace_scope: 'all' })).params, []);
  assert.deepEqual((await query({ role_id: 2, workspace_scope: 'team' })).params, []);
  assert.deepEqual((await query({ role_id: 2, workspace_scope: 'mine' })).params, [17]);
});

test('Manager can read every customer while profile writes retain team scope', async () => {
  const workspace = require('../services/customerWorkspace');
  const queries = [];
  const db = {query: async (sql, params) => {queries.push({sql, params}); return [[{id: 9, lead_id: null}]];}};
  await workspace.accessibleCustomer(db, 9, {id: 17, role_id: 2}, {readOnly: true});
  assert.doesNotMatch(queries.at(-1).sql, /manager_id|c.assigned_to=/);
  await workspace.accessibleCustomer(db, 9, {id: 17, role_id: 2});
  assert.match(queries.at(-1).sql, /manager_id=17/);
  await workspace.accessibleCustomer(db, 9, {id: 18, role_id: 3}, {readOnly: true});
  assert.match(queries.at(-1).sql, /c.assigned_to=\?/);
  assert.deepEqual(queries.at(-1).params, [9, 18, 18]);
});

test('Finance ignores owner scope and role ID ownership rules', async()=>{
 const result=await query({role_id:8,portal_role:'finance',workspace_scope:'mine'});
 assert.doesNotMatch(result.sql,/manager_id|AND c.assigned_to/);assert.deepEqual(result.params,[]);
});
