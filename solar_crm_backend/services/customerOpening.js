const crypto = require('crypto');
const { cents, validDate, validateImportFinancials } = require('./customerWorkspace');
const ready = new WeakMap();
const fail = (message) => {
  throw Object.assign(new Error(message), { status: 400 });
};
async function ensure(db) {
  if (!ready.has(db))
    ready.set(
      db,
      (async () => {
        await db.query(`CREATE TABLE IF NOT EXISTS customer_opening_records (
 customer_id INT PRIMARY KEY, request_key VARCHAR(80) NOT NULL UNIQUE, payload_hash CHAR(64) NOT NULL,
 invoice_amount DECIMAL(12,2) NOT NULL, amount_paid DECIMAL(12,2) NOT NULL,
 invoice_reference VARCHAR(100) NULL, payment_date DATE NULL, payment_mode VARCHAR(50) NULL,
 payment_reference VARCHAR(100) NULL, recorded_by INT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
 ) ENGINE=InnoDB`);
        const [columns] = await db.query(
          "SHOW COLUMNS FROM customer_opening_records LIKE 'plant_size_kw'"
        );
        if (!columns.length) {
          try {
            await db.query(
              'ALTER TABLE customer_opening_records ADD COLUMN plant_size_kw DECIMAL(10,3) NULL'
            );
          } catch (e) {
            if (e.code !== 'ER_DUP_FIELDNAME') throw e;
          }
        }
      })().catch((e) => {
        ready.delete(db);
        throw e;
      })
    );
  await ready.get(db);
}
function assertFinalAmount(data) {
  if (data.amount_basis != null && data.amount_basis !== '' && String(data.amount_basis).trim().toLowerCase() !== 'final')
    fail('Manual opening records require the final invoice amount, including any GST. Use bulk import for an explicit base plus GST amount.');
}
function validate(data) {
  assertFinalAmount(data);
  const financialError = validateImportFinancials(data);
  if (financialError) fail(financialError);
  const amount = cents(data.invoice_amount || '0'),
    paid = cents(data.payment_amount || '0');
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(paid))
    fail('Use non-negative amounts with up to 2 decimal places.');

  if (paid > 0 && !validDate(data.payment_date)) fail('Enter a valid payment date.');
  if (
    paid > 0 &&
    !['Bank Transfer', 'UPI', 'Cash', 'Cheque', 'Card', 'Other'].includes(data.payment_mode)
  )
    fail('Select a payment mode.');
  for (const k of ['invoice_reference', 'payment_reference'])
    if (data[k] != null && (typeof data[k] !== 'string' || data[k].length > 100))
      fail('Invoice/payment references must be text up to 100 characters.');
  if (!/^[a-zA-Z0-9-]{16,80}$/.test(data.request_key || ''))
    fail('Customer request ID is required. Refresh the form and retry.');
  const financial = require('./customerLedger').importFinancials({
    invoice_amount: data.invoice_amount || 0,
    payment_amount: data.payment_amount || 0,
    loan_sanctioned_amount: data.loan_sanctioned_amount || 0,
    loan_disbursed_amount: data.loan_disbursed_amount || 0,
    refund_paid_amount: data.refund_paid_amount || 0,
    refund_date: data.refund_date,
    refund_mode: data.refund_mode,
    refund_reference: data.refund_reference,
  });
  if (financial.error) fail(financial.error);
  const result = {
    amount: amount / 100,
    paid: paid / 100,
  };
  if (Object.hasOwn(data, 'loan_sanctioned_amount')) result.loan_sanctioned_amount = financial.values.loan_sanctioned_amount / 100;
  if (Object.hasOwn(data, 'loan_disbursed_amount')) result.loan_disbursed_amount = financial.values.loan_disbursed_amount / 100;
  if (Object.hasOwn(data, 'refund_paid_amount')) result.refund_paid_amount = financial.values.refund_paid_amount / 100;
  return result;
}
async function create(db, data, userId, insert) {
  const values = validate(data);
  await ensure(db);
  await require('./customerLedger').ensure(db);
  await require('./customerCollectionSchema').ensure(db);
  const c = await db.getConnection();
  const hash = crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
  try {
    await c.beginTransaction();
    const [[old]] = await c.query(
      'SELECT o.*,c.customer_code FROM customer_opening_records o JOIN customers c ON c.id=o.customer_id WHERE o.request_key=? FOR UPDATE',
      [data.request_key]
    );
    if (old) {
      if (old.payload_hash !== hash || Number(old.recorded_by) !== Number(userId))
        fail('Request ID was already used for different customer data.');
      await c.commit();
      return { id: old.customer_id, customer_code: old.customer_code };
    }
    const customer = await insert(c);
    await c.query(
      'INSERT INTO customer_opening_records(customer_id,request_key,payload_hash,invoice_amount,amount_paid,invoice_reference,payment_date,payment_mode,payment_reference,recorded_by,plant_size_kw,loan_sanctioned_amount,loan_disbursed_amount,refund_paid_amount,refund_date,refund_mode,refund_reference) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      [
        customer.id,
        data.request_key,
        hash,
        values.amount,
        values.paid,
        data.invoice_reference || null,
        values.paid ? data.payment_date : null,
        values.paid ? data.payment_mode : null,
        values.paid ? data.payment_reference || null : null,
        userId,
        data.plant_size_kw || null,
        values.loan_sanctioned_amount || 0,
        values.loan_disbursed_amount || 0,
        values.refund_paid_amount || 0,
        values.refund_paid_amount > 0 ? data.refund_date : null,
        values.refund_paid_amount > 0 ? data.refund_mode : null,
        data.refund_reference || null,
      ]
    );
    await c.commit();
    return customer;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
async function records(db, ids) {
  await ensure(db);
  await require('./customerLedger').ensure(db);
  await require('./customerCollectionSchema').ensure(db);
  if (!ids.length) return [];
  const [rows] = await db.query(
    "SELECT customer_id,DATE_FORMAT(due_date,'%Y-%m-%d') AS due_date,plant_size_kw,invoice_amount,amount_paid,loan_sanctioned_amount,loan_disbursed_amount,refund_paid_amount,DATE_FORMAT(refund_date,'%Y-%m-%d') AS refund_date,refund_mode,refund_reference,invoice_reference,DATE_FORMAT(payment_date,'%Y-%m-%d') AS payment_date,payment_mode,payment_reference,created_at FROM customer_opening_records WHERE customer_id IN (?)",
    [ids]
  );
  return rows;
}
const editFields = [
  'plant_size_kw',
  'invoice_amount',
  'payment_amount',
  'invoice_reference',
  'payment_date',
  'payment_mode',
  'payment_reference',
  'loan_sanctioned_amount',
  'loan_disbursed_amount',
  'refund_paid_amount',
  'refund_date',
  'refund_mode',
  'refund_reference',
];
async function update(db, id, data, save) {
  assertFinalAmount(data);
  if (!editFields.some((k) => Object.hasOwn(data, k))) return save(db);
  await ensure(db);
  await require('./customerLedger').ensure(db);
  await require('./customerCollectionSchema').ensure(db);
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [[customer]] = await c.query('SELECT id FROM customers WHERE id=? FOR UPDATE', [id]);
    if (!customer) throw Object.assign(new Error('Customer not found.'), { status: 404 });
    const [[old]] = await c.query(
      "SELECT *,DATE_FORMAT(payment_date,'%Y-%m-%d') AS payment_date FROM customer_opening_records WHERE customer_id=? FOR UPDATE",
      [id]
    );
    const merged = {
      ...old,
      payment_amount: old?.amount_paid ?? 0,
      ...Object.fromEntries(
        editFields.filter((k) => Object.hasOwn(data, k)).map((k) => [k, data[k]])
      ),
      request_key: 'customer-edit-validation',
    };
    const values = validate(merged);
    const result = await save(c);
    await c.query(
      `INSERT INTO customer_opening_records(customer_id,request_key,payload_hash,invoice_amount,amount_paid,invoice_reference,payment_date,payment_mode,payment_reference,plant_size_kw)
 VALUES (?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE invoice_amount=VALUES(invoice_amount),amount_paid=VALUES(amount_paid),invoice_reference=VALUES(invoice_reference),payment_date=VALUES(payment_date),payment_mode=VALUES(payment_mode),payment_reference=VALUES(payment_reference),plant_size_kw=VALUES(plant_size_kw)`,
      [
        id,
        old?.request_key || crypto.randomUUID(),
        old?.payload_hash ||
          crypto.createHash('sha256').update(JSON.stringify(merged)).digest('hex'),
        values.amount,
        values.paid,
        merged.invoice_reference || null,
        values.paid ? merged.payment_date : null,
        values.paid ? merged.payment_mode : null,
        values.paid ? merged.payment_reference || null : null,
        merged.plant_size_kw || null,
      ]
    );
    await c.query(
      'UPDATE customer_opening_records SET loan_sanctioned_amount=?,loan_disbursed_amount=?,refund_paid_amount=?,refund_date=?,refund_mode=?,refund_reference=? WHERE customer_id=?',
      [
        Number(merged.loan_sanctioned_amount || 0),
        Number(merged.loan_disbursed_amount || 0),
        Number(merged.refund_paid_amount || 0),
        Number(merged.refund_paid_amount) > 0 ? merged.refund_date : null,
        Number(merged.refund_paid_amount) > 0 ? merged.refund_mode : null,
        merged.refund_reference || null,
        id,
      ]
    );
    await c.commit();
    return result;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
module.exports = { ensure, validate, create, records, update };
