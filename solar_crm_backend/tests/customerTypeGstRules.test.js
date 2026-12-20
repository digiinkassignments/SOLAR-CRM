const test = require('node:test');
const assert = require('node:assert/strict');
const { validate, update, handler } = require('../services/customerTypeGstRules');

test('GST rule validation accepts only known types and explicit booleans', () => {
  const body = { gst_applicable: false, version: 1, reason: ' CA confirmed ' };
  assert.equal(validate('Residential', body), 'CA confirmed');
  for (const reason of [undefined, '', ' ']) assert.equal(validate('Residential', {...body, reason}), '');
  for (const input of [null, [], {}, { ...body, reason: {} }, { ...body, reason: 'x'.repeat(1001) }, { ...body, gst_applicable: 'false' }, { ...body, version: 0 }]) {
    assert.throws(() => validate('Residential', input), error => error.status === 400);
  }
  assert.throws(() => validate('Unknown', body), error => error.status === 400);
});

test('Non-admin rule writes are denied before any database access', async () => {
  for (const role_id of [2, 3, 4, 5, 6, 7]) {
    await assert.rejects(update(null, 'Residential', {}, { id: 1, role_id }), error => error.status === 403);
    for (const action of ['list', 'audit', 'update']) {
      let status;
      const res = { status(value) { status = value; return this; }, json() {} };
      await handler(action)({ user: { role_id } }, res, () => assert.fail('Unexpected next'));
      assert.equal(status, 403);
    }
  }
});
