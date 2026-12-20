'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { financials, completion, load } = require('../services/handoverCompletion');
const complete = { training_completed: 'Completed', app_demo_completed: 'Completed' };

test('zero or unset contract allows completion without customer sign-off', () => {
  for (const total_cost of [0, null, undefined, '0.00']) {
    const payment = financials({ total_cost, amount_received: 0 });
    assert.equal(payment.balance_due, 0);
    assert.deepEqual(completion(complete, payment), { allowed: true, missing: [], message: 'Nothing pending' });
  }
});
test('each pending or partial training/demo and actual payment is named', () => {
  for (const training_completed of ['Pending', 'Partial', 'Completed']) {
    for (const app_demo_completed of ['Pending', 'Partial', 'Completed']) {
      for (const balance_due of [0, 180000]) {
        const result = completion({ training_completed, app_demo_completed }, { balance_due });
        assert.equal(result.allowed, training_completed === 'Completed' && app_demo_completed === 'Completed' && balance_due === 0);
        assert.equal(result.missing.includes('plant training'), training_completed !== 'Completed');
        assert.equal(result.missing.includes('app demo'), app_demo_completed !== 'Completed');
        assert.equal(result.message.includes('payment of Rs. 1,80,000'), balance_due > 0);
        assert.ok(!result.message.includes('Still pending: .'));
      }
    }
  }
});
test('synced and unsynced disbursements counted once, only actual disbursed amounts', () => {
  const loans = [{ disbursed_amount: 500, loan_synced_to_project: 1 }, { disbursed_amount: 300, loan_synced_to_project: 0 }];
  const p = financials({ total_cost: 1000, amount_received: 700 }, {}, loans);
  assert.deepEqual(p, { contract_value: 1000, customer_payments: 200, loan_disbursed: 800, loan_synced: 500, project_received: 700, total_received: 1000, balance_due: 0 });
  assert.equal(financials({ total_cost: 1000, amount_received: 1000 }, {}, [loans[0]]).total_received, 1000);
});
test('authoritative zero project value wins over stale handover snapshot, negative balances clamp', () => {
  assert.equal(financials({ total_cost: 0, amount_received: 0 }, { contract_value: 1000, amount_paid: 0 }).balance_due, 0);
  assert.equal(financials({ total_cost: '1.20', amount_received: '1.21' }).balance_due, 0);
  assert.equal(financials({ total_cost: '1.20', amount_received: '1.19' }).balance_due, 0.01);
  assert.throws(() => financials({ total_cost: 'invalid' }), /valid/);
});
test('loan lookup is project-bound; only absent table permits no-loan fallback', async () => {
  const project = { id: 20, lead_id: 40, total_cost: 1000, amount_received: 200 };
  const p = await load({ async query(sql, args) {
    assert.deepEqual(args, [20, 40]);
    assert.match(sql, /loan_stage='Disbursed'/);
    assert.match(sql, /COUNT\(\*\)/);
    return [[{ disbursed_amount: 800, loan_synced_to_project: 0 }]];
  } }, project);
  assert.equal(p.balance_due, 0);
  assert.equal((await load({ query: async () => { throw Object.assign(Error(), { code: 'ER_NO_SUCH_TABLE' }); } }, project)).balance_due, 800);
  await assert.rejects(load({ query: async () => { throw Object.assign(Error('offline'), { code: 'ECONNRESET' }); } }, project), /offline/);
});
