const test = require('node:test');
const assert = require('node:assert/strict');
const policy = require('../services/quotationGstPolicy');
const db = rule => ({ query: async () => [[rule]] });
const rule = { customer_type: 'Residential', gst_applicable: 0, enabled: 1, version: 2 };

test('GST follows customer type; direct status/method overrides are denied', async () => {
  const user = { id: 3, role_id: 3 };
  const resolved = await policy.resolve(db(rule), { customer_type: 'Residential' }, null, user);
  assert.equal(resolved.gst_applicable, false);
  await assert.rejects(policy.resolve(db(rule), { customer_type: 'Residential', gst_applicable: true }, null, user), error => error.status === 403);
  await assert.rejects(policy.resolve(db(rule), { customer_type: 'Residential', gst_override: true }, null, user), error => error.status === 403);
  await assert.rejects(policy.resolve(db({ ...rule, enabled: 0 }), { customer_type: 'Residential' }, null, user), error => error.status === 409);
});

test('Admin exceptions require reason and retain rule version and exception marker', async () => {
  const user = { id: 1, role_id: 1 };
  await assert.rejects(policy.resolve(db(rule), { customer_type: 'Residential', gst_override: true }, null, user), error => error.status === 400);
  const value = await policy.resolve(db(rule), { customer_type: 'Residential', gst_override: true, gst_override_reason: 'CA instruction' }, null, user);
  assert.equal(value.gst_exception, true);
  assert.equal(value.gst_rule_version, 2);
  assert.equal(value.gst_override_reason, 'CA instruction');
});

test('Server calculation uses composite or item tax and subsidy is information only', () => {
  const commercial = { gst_applicable: true };
  const composite = policy.calculate({ base_price: 100000, subsidy_amount: 78000, gst_mode: 'solar_composite' }, null, commercial);
  assert.equal(composite.gstAmount, 8900);
  assert.equal(composite.netPayableAmount, 108900);
  const current = { base_price: 1000, line_items_json: JSON.stringify([{ name: 'A', quantity: 1, unit_price: 400, gst_rate: 5 }, { name: 'B', quantity: 1, unit_price: 600, gst_rate: 18 }]) };
  const itemised = policy.calculate({ gst_mode: 'itemised', discount_amount: 100 }, current, commercial);
  assert.equal(itemised.gstAmount, 115.2);
  assert.equal(itemised.tax.gst, itemised.gstAmount);
  const residential = policy.calculate({ gst_mode: 'itemised', discount_amount: 100 }, current, { gst_applicable: false });
  assert.equal(residential.totalAmount, 900);
  assert.equal(residential.effectiveGstRate, 0);
  assert.ok(residential.quotationItems.items.every(item => item.gst_amount === 0));
});

test('Issued quotations preserve treatment and cannot return to draft or change type', async () => {
  const current = { status: 'Sent', customer_type: 'Commercial', gst_applicable: 1 };
  const noDb = { query() { assert.fail('Issued treatment must not read a new rule'); } };
  const value = await policy.resolve(noDb, {}, current, { role_id: 3 });
  assert.equal(value.gst_applicable, true);
  for (const body of [{ customer_type: 'Residential' }, { status: 'Draft' }, { gst_applicable: false }]) {
    await assert.rejects(policy.resolve(noDb, body, current, { role_id: 1 }), error => error.status === 409);
  }
});
