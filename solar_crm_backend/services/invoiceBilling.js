const crypto = require('crypto');
const repository = require('../models/invoiceBillingRepository');
const quotationPolicy = require('./quotationGstPolicy');
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const round = value => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
const json = value => typeof value === 'string' ? JSON.parse(value) : value;
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const date = (value, label) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '') || !Number.isFinite(Date.parse(value + 'T00:00:00Z')) || new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value) fail(`Enter a valid ${label}.`);
  return value;
};
const text = (value, max, label, required = false) => {
  const result = String(value ?? '').trim();
  if ((required && !result) || result.length > max) fail(`${label} is required and must be at most ${max} characters.`);
  return result || null;
};
const amount = (value, label) => {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n < 0 || n > 9999999999.99 || Math.abs(n * 100 - Math.round(n * 100)) > .0001) fail(`Enter a non-negative ${label} with at most two decimal places.`);
  return round(n);
};

function canWrite(user) { return [1, 2].includes(Number(user.role_id)) || user.portal_role === 'finance'; }
function assertWrite(user) { if (!canWrite(user)) fail('Invoice changes require Admin, Manager or Finance access.', 403); }
async function accessible(db, row, user) {
  if (Number(user.role_id) === 1 || user.portal_role === 'finance') return true;
  if (![2, 3].includes(Number(user.role_id))) return false;
  if (row.lead_id) {
    const scope = require('../utils/managerScope');
    const condition = Number(user.role_id) === 2 ? scope.leadFor(user.id) : 'l.is_deleted=0 AND l.assigned_to=?';
    const params = Number(user.role_id) === 2 ? [row.lead_id] : [row.lead_id, user.id];
    const [[lead]] = await db.query(`SELECT l.id FROM leads l WHERE l.id=? AND ${condition}`, params);
    if (lead) return true;
  }
  return Number(user.role_id) === 3 && Number(row.created_by) === Number(user.id);
}
async function get(db, id, user, lock = false) {
  const [[row]] = await db.query(`SELECT * FROM invoices WHERE id=?${lock ? ' FOR UPDATE' : ''}`, [id]);
  if (!row || !await accessible(db, row, user)) fail('Invoice not found.', 404);
  return row;
}
async function transaction(db, task) {
  await repository.ensure(db);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const c = await db.getConnection();
    try { await c.beginTransaction(); const result = await task(c); await c.commit(); return result; }
    catch (e) {
      await c.rollback();
      if (!['ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(e.code) || attempt === 3) throw e;
    } finally { c.release(); }
    await new Promise(resolve => setTimeout(resolve, 25 * (attempt + 1)));
  }
}

function dateValue(value) {
  return value instanceof Date ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(value) : String(value).slice(0,10);
}

function quoteData(q) {
  return {
    quotation_id: q.id, lead_id: q.lead_id, customer_type: q.customer_type,
    customer_name: q.customer_name, customer_phone: q.customer_phone, customer_email: q.customer_email,
    customer_address: q.customer_address, city: q.city, state: q.state, pincode: q.pincode,
    system_capacity_kw: q.system_capacity_kw, system_type: q.system_type,
    panel_specs: [q.panel_brand, q.panel_type].filter(Boolean).join(' '),
    inverter_specs: [q.inverter_brand, q.inverter_capacity_kw ? `${q.inverter_capacity_kw} kW` : ''].filter(Boolean).join(' '),
    structure_type: q.structure_type, base_amount: q.base_price,
    installation_amount: q.structure_installation_cost, discount_amount: q.discount_amount,
    subsidy_amount: q.subsidy_amount, gst_rate: q.gst_rate, gst_mode: q.gst_mode,
    line_items: q.line_items_json ? json(q.line_items_json) : [], terms_and_conditions: q.terms_and_conditions,
  };
}
async function quote(db, id, user, lock = false) {
  const [[q]] = await db.query(`SELECT * FROM quotations WHERE id=?${lock ? ' FOR UPDATE' : ''}`, [id]);
  if (!q || !await require('./quotationGovernance').accessible(db, q, user)) fail('Quotation not found.', 404);
  if (q.status === 'Draft') fail('Issue the quotation before converting it to an invoice.', 409);
  if (['pending', 'rejected'].includes(q.discount_approval)) fail('Approve the quotation discount before conversion.', 409);
  return q;
}
async function calculate(db, body, current, user) {
  let data = { ...current, ...body }, inherited = null;
  // A quotation establishes the source tax snapshot. Draft type changes explicitly opt into the new rule.
  if (data.quotation_id) {
    const q = await quote(db, data.quotation_id, user);
    if (body.quotation_revision_number && Number(body.quotation_revision_number) !== Number(q.revision_number || 1)) fail('Quotation revision changed. Refresh before conversion.', 409);
    if (!current) {
      if (body.customer_type && q.customer_type && body.customer_type !== q.customer_type) fail('Conversion inherits the quotation type. Change it on the invoice draft.', 409);
      data = { ...body, ...quoteData(q), customer_type: q.customer_type || body.customer_type };
    }
    const previousPolicy = current?.gst_policy_json ? json(current.gst_policy_json) : null;
    if ((!current || data.customer_type === current.customer_type) && (!current || previousPolicy?.inherited_from_quotation)) inherited = previousPolicy || {
      customer_type: data.customer_type, gst_applicable: Number(q.gst_applicable ?? 1) === 1 && q.gst_mode !== 'none',
      gst_rule_version: q.gst_rule_version, gst_rule_applicable: q.gst_rule_applicable,
      gst_exception: !!q.gst_exception, gst_override_reason: q.gst_override_reason,
      inherited_from_quotation: q.id, quotation_revision: q.revision_number || 1,
    };
  }
  if (current && body.quotation_id !== undefined && Number(body.quotation_id) !== Number(current.quotation_id)) fail('Quotation reference cannot be changed.', 409);
  if (!data.customer_type) fail('Choose Residential, Commercial or Industrial customer type.');
  quotationPolicy.customerType(data.customer_type);
  // Avoid accepting a free GST toggle even on conversion.
  let policy;
  if (inherited && body.gst_override === undefined) {
    policy = { ...inherited, customer_type: data.customer_type, legacy: false };
    if (body.gst_applicable !== undefined && Boolean(Number(body.gst_applicable)) !== !!policy.gst_applicable) fail('The invoice inherits the quotation GST treatment.', 403);
    if (body.gst_mode === 'none' && policy.gst_applicable) fail('GST cannot be disabled through the method.', 403);
  } else policy = await quotationPolicy.resolve(db, { ...body, customer_type: data.customer_type }, current ? { ...current, status: 'Draft' } : null, user, { invoice: true });
  const base = amount(data.base_amount, 'base amount'), installation = amount(data.installation_amount, 'installation amount');
  const discount = amount(data.discount_amount, 'discount'), subsidy = amount(data.subsidy_amount, 'subsidy');
  const rate = Number(data.gst_rate ?? 18);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) fail('GST rate must be between 0 and 100.');
  let items = data.line_items == null ? [] : json(data.line_items);
  if (!Array.isArray(items) || items.length > 500) fail('Invoice items must be a list of at most 500 entries.');
  items = items.map(i => ({ ...i, gst_rate: Number(i.gst_rate ?? rate) }));
  const pricing = quotationPolicy.calculate({ base_price: base, structure_installation_cost: installation,
    discount_amount: discount, subsidy_amount: subsidy, gst_rate: rate,
    gst_mode: policy.gst_applicable ? (data.gst_mode === 'none' ? 'solar_composite' : data.gst_mode || 'solar_composite') : 'none',
    ...(items.length ? { line_items: items } : {}),
  }, null, { ...policy, legacy: false });
  const [[settings]] = await db.query('SELECT non_gst_title FROM crm_invoice_billing_settings WHERE id=1 LOCK IN SHARE MODE');
  const [[company]] = await db.query('SELECT * FROM settings LIMIT 1');
  const interstate = !!(data.state && company?.state && String(data.state).trim().toLowerCase() !== String(company.state).trim().toLowerCase());
  const gst = pricing.gstAmount, cgst = interstate ? 0 : round(gst / 2);
  return { policy, pricing, data, document_type: policy.gst_applicable ? 'Tax Invoice' : settings.non_gst_title,
    values: {
      customer_type: data.customer_type, customer_name: text(data.customer_name, 150, 'Customer name', true),
      customer_phone: text(data.customer_phone, 20, 'Phone', true), customer_email: text(data.customer_email, 150, 'Email'),
      customer_address: text(data.customer_address, 6000, 'Address'), city: text(data.city, 100, 'City'),
      state: text(data.state, 100, 'State'), pincode: text(data.pincode, 20, 'PIN code'),
      customer_gstin: policy.gst_applicable ? text(data.customer_gstin, 50, 'GSTIN') : null,
      system_capacity_kw: amount(data.system_capacity_kw ?? 1, 'capacity'), system_type: text(data.system_type || 'On-Grid', 50, 'System type'),
      panel_specs: text(data.panel_specs, 255, 'Panel details'), inverter_specs: text(data.inverter_specs, 255, 'Inverter details'), structure_type: text(data.structure_type, 100, 'Structure'),
      base_amount: pricing.persistedBasePrice, installation_amount: pricing.persistedStructureCost, discount_amount: pricing.persistedDiscount,
      taxable_amount: pricing.subtotalBeforeGst, gst_rate: pricing.effectiveGstRate, gst_amount: gst,
      cgst_amount: cgst, sgst_amount: interstate ? 0 : round(gst - cgst), igst_amount: interstate ? gst : 0,
      gross_total: pricing.totalAmount, net_payable_amount: pricing.totalAmount, subsidy_amount: subsidy,
      gst_mode: pricing.gstMode, gst_applicable: Number(policy.gst_applicable), gst_summary_json: JSON.stringify(pricing.tax),
      gst_off_reason: policy.gst_applicable ? null : 'Customer-type GST policy / inherited quotation treatment',
      gst_policy_json: JSON.stringify(policy), gst_exception: Number(!!policy.gst_exception), gst_override_reason: policy.gst_override_reason || null,
      document_type: policy.gst_applicable ? 'Tax Invoice' : settings.non_gst_title,
      line_items: pricing.quotationItems ? JSON.stringify(pricing.quotationItems.items) : null,
      invoice_date: date(dateValue(data.invoice_date || today()), 'invoice date'),
      due_date: data.due_date ? date(dateValue(data.due_date), 'due date') : null,
      terms_and_conditions: text(data.terms_and_conditions, 30000, 'Terms'), notes: text(data.notes, 6000, 'Notes'),
    } };
}

async function preview(db, body, user) {
  assertWrite(user); await repository.ensure(db);
  const current = body.invoice_id ? await get(db, body.invoice_id, user) : null;
  if (current && current.status !== 'Draft') fail('Issued invoice is final. Use a credit note and new invoice.', 409);
  const result = await calculate(db, body, current, user);
  return { ...result.values, policy: result.policy, inherited: !!result.policy.inherited_from_quotation };
}

async function create(db, body, user) {
  assertWrite(user);
  if (!['Draft', 'Issued', undefined].includes(body.status)) fail('Choose Draft or Issued status.');
  if (body.invoice_number) fail('Invoice numbers are allocated automatically from separate GST / non-GST series.');
  if (body.request_key && !/^[a-zA-Z0-9-]{16,80}$/.test(body.request_key)) fail('Invalid invoice request ID.');
  return transaction(db, async c => {
    const hash = crypto.createHash('sha256').update(JSON.stringify(body)).digest('hex');
    if (body.request_key) {
      const [[previous]] = await c.query('SELECT * FROM invoices WHERE creation_request_key=?', [body.request_key]);
      if (previous) {
        if (previous.creation_request_hash !== hash || Number(previous.created_by) !== Number(user.id) || !await accessible(c, previous, user)) fail('Invoice request ID already used.', 409);
        return previous;
      }
    }
    let source = null;
    if (body.quotation_id) {
      await quote(c, body.quotation_id, user, true);
      const [[existing]] = await c.query("SELECT id FROM invoices WHERE quotation_id=? AND status NOT IN ('Credited','Cancelled','Void') LIMIT 1", [body.quotation_id]);
      if (existing && !body.replaces_invoice_id) fail('This quotation already has an active invoice. Open it instead.', 409);
    }
    if (body.replaces_invoice_id) {
      source = await get(c, body.replaces_invoice_id, user, true);
      const credited = await repository.credits(c, source.id);
      if (round(credited) < round(source.gross_total)) fail('Fully credit the original invoice before creating its replacement.', 409);
      const [[replacement]] = await c.query('SELECT id FROM invoices WHERE replaces_invoice_id=? LIMIT 1', [source.id]);
      if (replacement) fail('A replacement already exists. Open that invoice instead.', 409);
      if (Number(source.quotation_id || 0) !== Number(body.quotation_id || 0)) fail('Replacement must reference the original quotation.', 409);
    }
    const result = await calculate(c, body, null, user);
    const v = result.values, status = body.status || 'Issued';
    const paid = amount(body.amount_paid, 'payment');
    if (status === 'Draft' && paid > 0) fail('Issue the invoice before recording a payment.');
    if (paid > v.net_payable_amount) fail('Payment exceeds the invoice total.');
    let customerId = body.customer_id || null;
    const leadId = result.data.lead_id || null;
    if (leadId) {
      if (!await accessible(c, { lead_id: leadId }, user)) fail('Lead not found.', 404);
      const [[lead]] = await c.query('SELECT customer_id FROM leads WHERE id=?', [leadId]);
      if (!lead) fail('Lead not found.', 404);
      customerId = lead?.customer_id || customerId;
      if (!customerId) {
        const [[linked]] = await c.query('SELECT id FROM customers WHERE lead_id=? ORDER BY id LIMIT 1', [leadId]);
        customerId = linked?.id || null;
      }
    }
    if (customerId) {
      const [[customer]] = await c.query('SELECT id,assigned_to FROM customers WHERE id=?', [customerId]);
      if (!customer) fail('Customer not found.', 404);
      // A Manager's standalone customer must still be in their sales team.
      if (Number(user.role_id) === 2 && !leadId) fail('Select a team lead for this invoice.', 403);
    }
    const values = { ...v, quotation_id: result.data.quotation_id || null, lead_id: leadId, customer_id: customerId,
      public_token: crypto.randomBytes(24).toString('hex'), created_by: user.id, status,
      billing_version: 1,
      invoice_number: status === 'Draft' ? `DRAFT-${crypto.randomBytes(10).toString('hex')}` : await repository.number(c, v.gst_applicable ? 'INV' : 'BOS'),
      amount_paid: paid, balance_due: round(v.net_payable_amount - paid),
      payment_status: paid === v.net_payable_amount ? 'Paid' : paid > 0 ? 'Partially Paid' : 'Unpaid',
      replaces_invoice_id: source?.id || null, issued_at: status === 'Issued' ? new Date() : null,
      creation_request_key: body.request_key || null, creation_request_hash: body.request_key ? hash : null,
    };
    const id = await repository.save(c, values);
    if (paid) await c.query(`INSERT INTO invoice_payments(invoice_id,amount,payment_date,payment_mode,reference_number,recorded_by)
      VALUES(?,?,?,?,?,?)`, [id, paid, date(body.payment_date || v.invoice_date, 'payment date'), text(body.payment_mode || 'Bank Transfer', 50, 'Payment mode'), text(body.payment_reference, 100, 'Reference'), user.id]);
    await repository.audit(c, id, user, status === 'Draft' ? 'Draft created' : 'Invoice issued', result.policy.change_reason || 'Customer-type policy applied; quotation treatment inherited when linked.', null, values);
    await activity(c, leadId, user, status === 'Draft' ? 'Invoice Draft Created' : 'Invoice Created', values.invoice_number);
    return { id, ...values };
  });
}

async function update(db, id, body, user, issue = false) {
  assertWrite(user);
  return transaction(db, async c => {
    const current = await get(c, id, user, true);
    if (current.status !== 'Draft') fail('Issued invoices are immutable. Create a credit note and replacement invoice.', 409);
    if (!Number.isSafeInteger(body.expected_version) || body.expected_version !== Number(current.billing_version)) fail('Invoice changed. Refresh the draft before saving.', 409);
    if (body.status && body.status !== 'Draft') fail('Use Issue invoice to finalise this draft.');
    if (Number(body.amount_paid || 0) > 0) fail('Record payments after issuing the invoice.');
    const result = await calculate(c, body, current, user);
    const values = { ...result.values, balance_due: result.values.net_payable_amount,
      billing_version: Number(current.billing_version) + 1,
      payment_status: result.values.net_payable_amount === 0 ? 'Paid' : 'Unpaid' };
    if (issue) Object.assign(values, { status: 'Issued', issued_at: new Date(), invoice_number: await repository.number(c, values.gst_applicable ? 'INV' : 'BOS') });
    await repository.save(c, values, id);
    await repository.audit(c, id, user, issue ? 'Draft issued' : 'Draft updated', result.policy.change_reason || 'Draft calculation saved from customer-type rule or quotation snapshot.', current, values);
    if (issue) await activity(c, current.lead_id, user, 'Invoice Created', values.invoice_number);
    return { ...current, ...values };
  });
}

async function remove(db, ids, user) {
  assertWrite(user);
  if (!Array.isArray(ids) || !ids.length || ids.length > 150 || ids.some(id => !Number.isSafeInteger(Number(id)) || Number(id) < 1)) fail('Select up to 150 valid drafts.');
  return transaction(db, async c => {
    const rows = [];
    for (const id of [...new Set(ids.map(Number))].sort((a,b) => a-b)) {
      const row = await get(c, id, user, true);
      if (row.status !== 'Draft') fail('Issued invoices cannot be deleted. Use a credit note and replacement invoice.', 409);
      rows.push(row);
    }
    for (const row of rows) {
      await repository.audit(c, row.id, user, 'Draft deleted', 'Unissued draft removed.', row, { deleted: true });
      await c.query('DELETE FROM invoices WHERE id=?', [row.id]);
    }
    return { affectedRows: rows.length };
  });
}

async function credit(db, id, body, user) {
  assertWrite(user);
  const reason = text(body.reason, 1000, 'Credit-note reason') || '';
  if (!/^[a-zA-Z0-9-]{16,80}$/.test(body.request_key || '')) fail('A valid credit-note request ID is required.');
  return transaction(db, async c => {
    const invoice = await get(c, id, user, true);
    if (invoice.status === 'Draft') fail('Drafts can be edited; issue an invoice before crediting it.', 409);
    const hash = crypto.createHash('sha256').update(JSON.stringify([Number(id), reason])).digest('hex');
    const [[previous]] = await c.query('SELECT * FROM customer_credit_notes WHERE request_key=?', [body.request_key]);
    if (previous) {
      if (previous.request_hash !== hash || Number(previous.recorded_by) !== Number(user.id)) fail('Credit request ID already used.', 409);
      return creditDocument(previous);
    }
    const credited = await repository.credits(c, id), remaining = round(Number(invoice.gross_total) - credited);
    if (remaining <= 0) fail('This invoice is already fully credited.', 409);
    if (body.amount !== undefined && amount(body.amount, 'credit amount') !== remaining) fail('Use the full remaining invoice amount for a correction credit note.');
    // This correction flow credits the entire remaining invoice. No tax is re-derived from current rules.
    const factor = remaining / Number(invoice.gross_total), snapshot = { ...invoice };
    for (const key of ['base_amount','installation_amount','discount_amount','taxable_amount','gst_amount','cgst_amount','sgst_amount','igst_amount']) snapshot[key] = round(Number(invoice[key] || 0) * factor);
    if (Number(invoice.gst_applicable ?? 1) === 0 || invoice.gst_mode === 'none') for (const key of ['gst_amount','cgst_amount','sgst_amount','igst_amount','gst_rate']) snapshot[key] = 0;
    snapshot.taxable_amount = round(remaining - snapshot.gst_amount);
    snapshot.base_amount = round(snapshot.taxable_amount + snapshot.discount_amount - snapshot.installation_amount);
    snapshot.line_items = null;
    snapshot.gst_summary_json = null;
    snapshot.gross_total = snapshot.net_payable_amount = remaining;
    snapshot.subsidy_amount = snapshot.amount_paid = snapshot.balance_due = 0;
    snapshot.document_type = 'Credit Note'; snapshot.original_invoice_number = invoice.invoice_number;
    snapshot.original_invoice_id = invoice.id; snapshot.notes = reason;
    snapshot.invoice_date = today(); snapshot.status = 'Issued'; snapshot.payment_status = 'Credit issued';
    const creditNumber = await repository.number(c, Number(snapshot.gst_applicable ?? 1) && snapshot.gst_mode !== 'none' ? 'CN-GST' : 'CN-NGST');
    snapshot.invoice_number = creditNumber;
    snapshot.public_token = crypto.randomBytes(24).toString('hex');
    let customerId = invoice.customer_id;
    if (!customerId && invoice.lead_id) {
      const [[lead]] = await c.query('SELECT customer_id FROM leads WHERE id=?', [invoice.lead_id]);
      customerId = lead?.customer_id;
      if (!customerId) {
        const [[linked]] = await c.query('SELECT id FROM customers WHERE lead_id=? ORDER BY id LIMIT 1', [invoice.lead_id]);
        customerId = linked?.id;
      }
    }
    const [result] = await c.query(`INSERT INTO customer_credit_notes
      (customer_id,invoice_id,amount,credit_date,reference,recorded_by,request_key,credit_number,public_token,reason,snapshot_json,request_hash)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`, [customerId || null, invoice.id, remaining, snapshot.invoice_date, creditNumber, user.id, body.request_key, creditNumber, snapshot.public_token, reason, JSON.stringify(snapshot), hash]);
    await repository.save(c, { status: 'Credited', balance_due: 0, billing_version: Number(invoice.billing_version) + 1 }, id);
    await repository.audit(c, id, user, 'Credit note issued', reason, { credited_amount: credited, status: invoice.status }, { credit_note_id: result.insertId, credit_number: creditNumber, amount: remaining, original_gst: invoice.gst_applicable, original_mode: invoice.gst_mode });
    await activity(c, invoice.lead_id, user, 'Credit Note Issued', `${creditNumber}; original invoice ${invoice.invoice_number}`);
    return { ...snapshot, id: result.insertId, credit_note_id: result.insertId };
  });
}
function creditDocument(row) { return row.snapshot_json ? { ...json(row.snapshot_json), id: row.id, credit_note_id: row.id } : row; }
function publicCompany(row = {}) {
  const fields = ['company_name','company_email','company_phone','company_address','address','city','state','country','pincode',
    'website','company_logo','logo_url','logo','gst_number','pan_number','bank_name','account_name','account_number','ifsc_code','branch_name','upi_id'];
  return Object.fromEntries(fields.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]]));
}
function publicDocument(row) {
  const result = { ...row, company: publicCompany(row.company || {}) };
  for (const field of ['creation_request_key','creation_request_hash','gst_policy_json']) delete result[field];
  return result;
}
async function history(db, id, user) {
  await repository.ensure(db); const invoice = await get(db, id, user);
  const [notes] = await db.query('SELECT * FROM customer_credit_notes WHERE invoice_id=? ORDER BY id DESC', [id]);
  const [audit] = await db.query('SELECT id,action,reason,actor_id,created_at FROM crm_invoice_billing_audit WHERE invoice_id=? ORDER BY id DESC LIMIT 100', [id]);
  return { invoice, credit_notes: notes.map(creditDocument), audit, credited_amount: await repository.credits(db, id) };
}
async function settings(db, user, body) {
  if (Number(user.role_id) !== 1) fail('Only Super Admin can configure invoice titles.', 403);
  await repository.ensure(db);
  if (!body) { const [[row]] = await db.query('SELECT * FROM crm_invoice_billing_settings WHERE id=1'); return row; }
  if (!['Invoice', 'Bill of Supply'].includes(body.non_gst_title)) fail('Choose Invoice or Bill of Supply.');
  const reason = text(body.reason, 1000, 'Settings change reason') || '';
  return transaction(db, async c => {
    const [[row]] = await c.query('SELECT * FROM crm_invoice_billing_settings WHERE id=1 FOR UPDATE');
    if (Number(body.version) !== Number(row.version)) fail('Settings changed. Refresh before saving.', 409);
    await c.query('UPDATE crm_invoice_billing_settings SET non_gst_title=?,version=version+1,updated_by=?,updated_at=UTC_TIMESTAMP() WHERE id=1', [body.non_gst_title, user.id]);
    await repository.audit(c, null, user, 'Invoice settings changed', reason, row, { non_gst_title: body.non_gst_title });
    return { ...row, non_gst_title: body.non_gst_title, version: Number(row.version) + 1 };
  });
}
async function activity(db, leadId, user, action, value) {
  if (leadId) await db.query('INSERT INTO lead_activity_logs(lead_id,action_type,new_value,remark,performed_by) VALUES(?,?,?,?,?)', [leadId, action, value, value, user.id]);
}

module.exports = { ensure: repository.ensure, accessible, get, calculate, preview, create, update, remove, credit, history, settings, creditDocument, canWrite, publicCompany, publicDocument };
