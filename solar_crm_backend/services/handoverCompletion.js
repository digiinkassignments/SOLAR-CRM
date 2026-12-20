'use strict';

const invalid = message => Object.assign(new Error(message), { status: 422 });
function cents(value) {
  if (value == null || value === '') return 0;
  if (typeof value === 'boolean' || !Number.isFinite(Number(value)) || Number(value) < 0)
    throw invalid('Enter valid non-negative handover payment amounts.');
  return Math.round(Number(value) * 100);
}
function financials(project, saved = {}, loans = []) {
  // Project receipts already contain loans marked synced by the existing loan service.
  // Never add those loans a second time or trust a browser-supplied balance.
  const contract = cents(project.total_cost ?? saved?.contract_value);
  const received = cents(project.amount_received ?? saved?.amount_paid);
  const disbursed = loans.reduce((sum, loan) => sum + cents(loan.disbursed_amount), 0);
  const synced = loans.reduce((sum, loan) => sum + (Number(loan.loan_synced_to_project) === 1 ? cents(loan.disbursed_amount) : 0), 0);
  const customer = Math.max(0, received - synced);
  return {
    contract_value: contract / 100, customer_payments: customer / 100,
    loan_disbursed: disbursed / 100, loan_synced: synced / 100,
    project_received: received / 100, total_received: (customer + disbursed) / 100,
    balance_due: Math.max(0, contract - customer - disbursed) / 100,
  };
}
function completion(handover, payment) {
  const missing = [];
  if (handover?.training_completed !== 'Completed') missing.push('plant training');
  if (handover?.app_demo_completed !== 'Completed') missing.push('app demo');
  const balance = cents(payment.balance_due) / 100;
  if (balance > 0) missing.push(`payment of Rs. ${balance.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
  return { allowed: missing.length === 0, missing, message: missing.length ? `Still pending: ${missing.join(', ')}.` : 'Nothing pending' };
}
async function load(db, project, saved) {
  let loans;
  try {
    [loans] = await db.query(`SELECT disbursed_amount,loan_synced_to_project FROM solar_loans l
      WHERE l.loan_stage='Disbursed' AND l.disbursed_amount>0
      AND (l.project_id=? OR (l.project_id IS NULL AND l.lead_id=?
        AND (SELECT COUNT(*) FROM projects p WHERE p.lead_id=l.lead_id AND p.is_deleted=0)=1))`,
    [project.id, project.lead_id || null]);
  } catch (error) {
    // A tenant with no loan module/table has no recorded loan disbursements.
    if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
    loans = [];
  }
  return financials(project, saved, loans);
}
module.exports = { financials, completion, load };
