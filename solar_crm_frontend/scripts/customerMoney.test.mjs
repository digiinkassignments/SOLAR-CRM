import test from 'node:test';
import assert from 'node:assert/strict';
import { currency, moneyInput, openingSummary } from '../src/pages/Customers/customerMoney.js';

test('Indian currency and partial decimal inputs remain readable without changing API amounts', () => {
  assert.equal(currency(300000), '₹3,00,000');
  assert.equal(currency(-10000), '-₹10,000');
  assert.equal(moneyInput('300000.50'), '3,00,000.50');
  assert.equal(moneyInput('300000.'), '3,00,000.');
  assert.equal(moneyInput(''), '');
});
test('net balance distinguishes credit, collection due and settled after refunds', () => {
  const row = { invoice_amount: '300000', payment_amount: '260000', loan_disbursed_amount: '50000' };
  assert.deepEqual(openingSummary(row), { received: 310000, net: -10000 });
  assert.equal(openingSummary({ ...row, refund_paid_amount: '10000' }).net, 0);
  assert.equal(openingSummary({ ...row, loan_disbursed_amount: '20000' }).net, 20000);
  assert.equal(openingSummary({ invoice_amount: '0.30', payment_amount: '0.10', loan_disbursed_amount: '0.20' }).net, 0);
});
