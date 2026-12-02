const rules = require('./customerTypeGstRules');
const { solarTax } = require('../utils/solarTax');
const ready = new WeakMap();
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };

async function ensure(db) {
  if (!db.getConnection) return;
  if (!ready.has(db)) ready.set(db, (async () => {
    await rules.ensure(db);
    for (const [column, type] of [
      ['customer_type', 'VARCHAR(24) NULL'],
      ['line_items_json', 'LONGTEXT NULL'],
      ['gst_rule_version', 'INT NULL'],
      ['gst_rule_applicable', 'TINYINT(1) NULL'],
      ['gst_exception', 'TINYINT(1) NOT NULL DEFAULT 0'],
      ['gst_override_reason', 'VARCHAR(1000) NULL'],
      ['gst_policy_json', 'LONGTEXT NULL'],
    ]) {
      try { await db.query(`ALTER TABLE quotations ADD COLUMN ${column} ${type}`); }
      catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error; }
    }
    await db.query(`CREATE TABLE IF NOT EXISTS crm_document_gst_policy_audit (
      id BIGINT AUTO_INCREMENT PRIMARY KEY, quotation_id BIGINT NOT NULL,
      actor_id BIGINT NOT NULL, reason VARCHAR(1000) NOT NULL,
      old_value JSON NULL, new_value JSON NOT NULL,
      created_at DATETIME NOT NULL, INDEX idx_quote_gst_audit (quotation_id,id)
    ) ENGINE=InnoDB`);
  })().catch(error => { ready.delete(db); throw error; }));
  await ready.get(db);
}

function customerType(value) {
  if (!rules.TYPES.includes(value)) fail('Customer type is required: Residential, Commercial or Industrial.');
  return value;
}

async function resolve(db, body, current, user, options = {}) {
  const issued = current && current.status !== 'Draft';
  const type = body.customer_type ?? current?.customer_type;
  if (issued) {
    if (body.status === 'Draft') fail('An issued quotation cannot be moved back to Draft. Duplicate it instead.', 409);
    if (body.customer_type && body.customer_type !== current.customer_type) fail('Customer type is locked after issue. Duplicate this quotation to create a new draft.', 409);
    const applicable = Number(current.gst_applicable ?? 1) === 1;
    if (body.gst_override !== undefined || (body.gst_applicable !== undefined && Boolean(Number(body.gst_applicable)) !== applicable) || (body.gst_mode === 'none' && applicable)) {
      fail('GST treatment is locked after issue. Create a new draft.', 409);
    }
    return { customer_type: current.customer_type, gst_applicable: applicable,
      gst_rule_applicable: current.gst_rule_applicable, gst_rule_version: current.gst_rule_version,
      gst_exception: Boolean(current.gst_exception), gst_override_reason: current.gst_override_reason,
      legacy: !current.gst_policy_json || JSON.parse(current.gst_policy_json).legacy === true, issued: true };
  }
  customerType(type);
  // Residential quotation GST is a per-document choice; legacy CA flags are irrelevant.
  if (type === 'Residential' && !options.invoice) {
    const requested = body.gst_applicable ?? body.gst_override ?? (current?.customer_type === type ? current.gst_applicable : false);
    if (![true,false,0,1].includes(requested)) fail('Invalid GST status.');
    return {customer_type:type,gst_applicable:Boolean(Number(requested)),gst_rule_applicable:false,
      gst_rule_version:null,gst_exception:false,gst_override_reason:null,legacy:false,issued:false};
  }
  // Rule reads use the already prepared transaction connection, without DDL.
  const [[rule]] = await db.query('SELECT * FROM crm_customer_type_gst_rules WHERE customer_type=? LOCK IN SHARE MODE', [type]);
  if (!rule) fail('GST rule unavailable. Ask Super Admin to review Settings.', 409);
  const expected = Number(rule.gst_applicable) === 1;
  let applicable = expected;
  let reason = null;
  const keepOverride = current?.gst_exception && type === current.customer_type && body.gst_override === undefined;
  if (keepOverride) {
    applicable = Number(current.gst_applicable) === 1;
    reason = current.gst_override_reason;
  }
  if (body.gst_override !== undefined) {
    if (Number(user.role_id) !== 1) fail('Only Super Admin can override a document GST rule.', 403);
    if (typeof body.gst_override !== 'boolean') fail('Choose an explicit GST override value.');
    reason = typeof body.gst_override_reason === 'string' ? body.gst_override_reason.trim() : '';
    if (reason.length > 1000) fail('Reason must be at most 1,000 characters.');
    applicable = body.gst_override;
  }
  if (!rule.enabled && !applicable) fail('Residential Not charged is pending CA acknowledgement. Ask Super Admin to activate the rule in Settings.', 409);
  if (body.gst_applicable !== undefined && ![true, false, 0, 1].includes(body.gst_applicable)) fail('Invalid GST status.');
  if (body.gst_applicable !== undefined && Boolean(Number(body.gst_applicable)) !== applicable) fail('GST is determined by customer type. Use the Super Admin exception workflow to change it.', 403);
  if (body.gst_mode === 'none' && applicable) fail('GST cannot be disabled through the tax method.', 403);
  return { customer_type: type, gst_applicable: applicable, gst_rule_applicable: expected,
    gst_rule_version: rule.version, gst_exception: applicable !== expected,
    gst_override_reason: applicable !== expected ? reason : null,
    change_reason: body.gst_override !== undefined ? reason : null, legacy: false, issued: false };
}

const buildQuotationItems = (rawItems, discountAmount = 0) => {
  if (!Array.isArray(rawItems)) return null;
  const items = rawItems.map((item) => {
    const quantity = Number(item.quantity);
    const unitPrice = Number(item.unit_price);
    const gstRate = Number(item.gst_rate);
    if (!item.name || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0 || !Number.isFinite(gstRate) || gstRate < 0 || gstRate > 100) {
      throw Object.assign(new Error("Quotation items need a name, positive quantity, non-negative price, and valid GST rate."), { status: 400 });
    }
    return {
      stock_item_id: item.stock_item_id ? Number(item.stock_item_id) : null,
      item_code: item.item_code || null,
      name: String(item.name).trim().slice(0, 200),
      description: item.description ? String(item.description).trim().slice(0, 500) : null,
      hsn_code: item.hsn_code ? String(item.hsn_code).trim().slice(0, 20) : null,
      unit: item.unit ? String(item.unit).trim().slice(0, 50) : "Piece",
      quantity,
      unit_price: unitPrice,
      gst_rate: gstRate,
      taxable_amount: Math.round(quantity * unitPrice * 100) / 100,
    };
  });
  const subtotal = items.reduce((sum, item) => sum + item.taxable_amount, 0);
  const discount = Math.min(subtotal, Math.max(0, Number(discountAmount) || 0));
  let discountAllocated = 0;
  const normalized = items.map((item, index) => {
    const allocated = index === items.length - 1
      ? Math.round((discount - discountAllocated) * 100) / 100
      : Math.round((subtotal ? discount * item.taxable_amount / subtotal : 0) * 100) / 100;
    discountAllocated += allocated;
    const taxableAfterDiscount = Math.max(0, Math.round((item.taxable_amount - allocated) * 100) / 100);
    const gstAmount = Math.round(taxableAfterDiscount * item.gst_rate) / 100;
    return { ...item, discount_amount: allocated, taxable_after_discount: taxableAfterDiscount, gst_amount: gstAmount, total_amount: Math.round((taxableAfterDiscount + gstAmount) * 100) / 100 };
  });
  return { items: normalized, subtotal, discount, taxableTotal: Math.max(0, subtotal - discount), gstTotal: normalized.reduce((sum, item) => sum + item.gst_amount, 0), total: normalized.reduce((sum, item) => sum + item.total_amount, 0) };
};



function calculate(body, current, policy) {
  const data = { ...current, ...body };
  const money = key => {
    const value = Number(data[key] || 0);
    if (!Number.isFinite(value) || value < 0) fail(`${key} must be a non-negative amount.`);
    return value;
  };
  const numBasePrice = money('base_price');
  const numStructureCost = money('structure_installation_cost');
  const numDiscount = money('discount_amount');
  const numSubsidy = money('subsidy_amount');
  const numGstRate = Number(data.gst_rate ?? 13.8);
  if (!Number.isFinite(numGstRate) || numGstRate < 0 || numGstRate > 100) fail('Invalid GST rate.');
  const gstMode = policy.gst_applicable ? (data.gst_mode && data.gst_mode !== 'none' ? data.gst_mode : 'solar_composite') : 'none';
  if (!['none', 'solar_composite', 'itemised'].includes(gstMode)) fail('Invalid GST method.');
  if (body.line_items !== undefined && !Array.isArray(body.line_items)) fail('Quotation line items must be a list.');
  let rawItems = body.line_items;
  if (rawItems === undefined && current?.line_items_json) {
    const priceChanged = ['base_price', 'structure_installation_cost'].some(key => body[key] !== undefined && Number(body[key]) !== Number(current[key]));
    if (!priceChanged) rawItems = typeof current.line_items_json === 'string' ? JSON.parse(current.line_items_json) : current.line_items_json;
  }
  let quotationItems = Array.isArray(rawItems) && rawItems.length ? buildQuotationItems(rawItems, numDiscount) : null;
  if (quotationItems && gstMode !== 'itemised') quotationItems.items = quotationItems.items.map(item => ({ ...item, gst_amount: 0, total_amount: item.taxable_after_discount }));
  const subtotalBeforeGst = quotationItems ? quotationItems.taxableTotal : Math.max(0, numBasePrice + numStructureCost - numDiscount);
  const tax = solarTax({ mode: gstMode, subtotal: subtotalBeforeGst, rate: numGstRate });
  const gstAmount = gstMode === 'itemised' && quotationItems ? Math.round(quotationItems.gstTotal * 100) / 100 : tax.gst;
  const totalAmount = Math.round((subtotalBeforeGst + gstAmount) * 100) / 100;
  const effectiveGstRate = !policy.gst_applicable ? 0 : subtotalBeforeGst ? Number((gstAmount / subtotalBeforeGst * 100).toFixed(2)) : tax.effectiveRate;
  Object.assign(tax, { gst: gstAmount, total: totalAmount, effectiveRate: effectiveGstRate });
  return { gstMode, quotationItems, tax, subtotalBeforeGst, gstAmount, totalAmount, effectiveGstRate,
    persistedBasePrice: quotationItems ? quotationItems.subtotal : numBasePrice,
    persistedStructureCost: quotationItems ? 0 : numStructureCost,
    persistedDiscount: quotationItems ? quotationItems.discount : numDiscount,
    numSubsidy, netPayableAmount: policy.legacy ? Math.max(0, totalAmount - numSubsidy) : totalAmount,
    clearStoredItems: Boolean(current?.line_items_json) && !quotationItems };
}

async function persist(db, id, policy, previous, user) {
  const exceptionChanged = policy.gst_exception && (!previous ||
    previous.customer_type !== policy.customer_type ||
    Number(previous.gst_applicable) !== Number(policy.gst_applicable) ||
    previous.gst_override_reason !== policy.gst_override_reason);
  await db.query(`UPDATE quotations SET customer_type=?,gst_rule_version=?,gst_rule_applicable=?,
    gst_exception=?,gst_override_reason=?,gst_policy_json=? WHERE id=?`,
  [policy.customer_type || null, policy.gst_rule_version ?? null, policy.gst_rule_applicable == null ? null : Number(policy.gst_rule_applicable),
    Number(policy.gst_exception), policy.gst_override_reason || null, JSON.stringify(policy), id]);
  await db.query(`INSERT INTO crm_document_gst_policy_audit
    (quotation_id,actor_id,reason,old_value,new_value,created_at) VALUES (?,?,?,?,?,UTC_TIMESTAMP())`,
  [id, user.id, policy.change_reason || (exceptionChanged ? policy.gst_override_reason : 'Customer-type policy applied or retained; issued treatment preserved where applicable.'),
    previous ? JSON.stringify({ customer_type: previous.customer_type, gst_applicable: previous.gst_applicable, gst_exception: previous.gst_exception, gst_override_reason: previous.gst_override_reason }) : null,
    JSON.stringify(policy)]);
}

async function applyPricing(db, id, policy, pricing) {
  await db.query(`UPDATE quotations SET gst_applicable=?,gst_mode=?,gst_amount=?,gst_rate=?,
    gst_summary_json=?,total_amount=?,net_payable_amount=?,document_type=?,line_items_json=? WHERE id=?`,
  [Number(policy.gst_applicable), pricing.gstMode, pricing.gstAmount, pricing.effectiveGstRate,
    JSON.stringify({ ...pricing.tax, gst: pricing.gstAmount, total: pricing.totalAmount }), pricing.totalAmount, pricing.netPayableAmount,
    policy.gst_applicable ? 'Quotation' : 'Non-GST Quotation', pricing.quotationItems ? JSON.stringify(pricing.quotationItems.items) : null, id]);
}

async function preview(req, res) {
  try {
    await ensure(req.db);
    let current = null;
    if (req.body.quotation_id) {
      const [[row]] = await req.db.query('SELECT * FROM quotations WHERE id=?', [req.body.quotation_id]);
      if (!row || !await require('./quotationGovernance').accessible(req.db, row, req.user)) fail('Quotation not found.', 404);
      current = row;
    }
    const policy = await resolve(req.db, req.body, current, req.user);
    res.json({ success: true, data: { policy, ...calculate(req.body, current, policy) } });
  } catch (error) { res.status(error.status || 400).json({ success: false, message: error.message }); }
}

module.exports = { ensure, customerType, resolve, calculate, persist, applyPricing, preview };
