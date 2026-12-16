const fail = (message, status = 400) => {
  throw Object.assign(Error(message), {
    status
  });
};
const ready = new WeakMap();
async function ensure(db) {
  if (!ready.has(db)) ready.set(db, (async () => {
    const [cols] = await db.query('SHOW COLUMNS FROM stock_transactions');
    for (const [name, definition] of Object.entries({
      customer_id: 'INT NULL',
      edit_version: 'INT NOT NULL DEFAULT 0'
    })) {
      if (!cols.some(c => c.Field === name)) try {
        await db.query(`ALTER TABLE stock_transactions ADD COLUMN ${name} ${definition}`);
      } catch (e) {
        if (e.code !== 'ER_DUP_FIELDNAME') throw e;
      }
    }
    await db.query(`CREATE TABLE IF NOT EXISTS stock_ledger_baselines(item_id INT PRIMARY KEY,opening_stock INT NOT NULL,opening_reserved INT NOT NULL,opening_price DECIMAL(12,2) NOT NULL) ENGINE=InnoDB`);
    await require("./stockFifo").ensure(db);
    await db.query(`CREATE TABLE IF NOT EXISTS stock_transaction_edits(id BIGINT AUTO_INCREMENT PRIMARY KEY,transaction_id INT NOT NULL,edited_by INT NOT NULL,edited_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,before_json LONGTEXT NOT NULL,after_json LONGTEXT NOT NULL,reason VARCHAR(1000) NULL,KEY txn_history(transaction_id,id)) ENGINE=InnoDB`);
  })().catch(e => {
    ready.delete(db);
    throw e;
  }));
  return ready.get(db);
}
async function customer(db, id) {
  if (id === null || id === undefined || id === '') return null;
  if (!Number.isSafeInteger(Number(id)) || Number(id) <= 0) fail('Choose a customer from the list.');
  const [[row]] = await db.query("SELECT id FROM customers WHERE id=? AND LOWER(status) NOT IN ('archived','deleted')", [id]);
  if (!row) fail('Customer is unavailable. Choose another customer.');
  return Number(id);
}
// Only references that involve a site/customer may carry a customer link.
function referenceFields(data) {
  const reference = data.reference_type === 'DAMAGED' ? 'DAMAGE' : (data.reference_type || 'PURCHASE');
  const purchase = data.transaction_type === 'IN' && reference === 'PURCHASE';
  const site = ['PROJECT', 'LEAD'].includes(reference) || (data.transaction_type === 'IN' && reference === 'RETURN');
  return {...data, reference_type: reference,
    customer_id: site ? data.customer_id : null,
    reference_number: site ? data.reference_number : null,
    reference_id: site ? data.reference_id : null,
    vendor_name: purchase ? data.vendor_name : null,
    vendor_invoice: purchase ? data.vendor_invoice : null};
}
async function lockItems(c, ids) {
  const [items] = await c.query('SELECT * FROM stock_items WHERE id IN (?) ORDER BY id FOR UPDATE', [ids]);
  if (items.length !== ids.length) fail('Stock item not found.', 404);
  for (const item of items) {
    const [rows] = await c.query('SELECT * FROM stock_transactions WHERE item_id=? ORDER BY created_at,id FOR UPDATE', [item.id]);
    const reserveDelta = rows.reduce((n, r) => n + (r.transaction_type === 'RESERVED' ? Number(r.quantity) : r.transaction_type === 'RELEASED' ? -Number(r.quantity) : 0), 0);
    await c.query('INSERT IGNORE INTO stock_ledger_baselines VALUES (?,?,?,?)', [item.id, Number(item.current_stock)-rows.reduce((n,r)=>n+(r.transaction_type==='IN'?Number(r.quantity):r.transaction_type==='OUT'?-Number(r.quantity):r.transaction_type==='ADJUSTMENT'?Number(r.quantity_after)-Number(r.quantity_before):0),0), Number(item.reserved_stock) - reserveDelta, item.unit_price]);
  }
  return items;
}
// Pure replay also validates every historical point, including reservations.
function replay(rows, baseline) {
  let stock = Number(baseline.opening_stock),
    reserved = Number(baseline.opening_reserved),
    price = Number(baseline.opening_price);
  return rows.map(row => {
    const before = stock,
      q = Number(row.quantity);
    if (row.transaction_type === 'IN') stock += q;else if (row.transaction_type === 'OUT') stock -= q;else if (row.transaction_type === 'ADJUSTMENT') stock += Number(row.quantity_after) - Number(row.quantity_before);else if (row.transaction_type === 'RESERVED') reserved += q;else if (row.transaction_type === 'RELEASED') reserved -= q;
    if (stock < 0 || reserved < 0) {
      const d = row.created_at instanceof Date ? row.created_at.toISOString().slice(0, 10) : String(row.created_at).slice(0, 10);
      fail(`This change would make stock negative or unavailable on ${d}.`);
    }
    if (row.unit_price != null) price = Number(row.unit_price);
    return {
      ...row,
      quantity_before: before,
      quantity_after: stock,
      reserved_after: reserved,
      price_after: price,
      total_value: Math.round(q * Number(row.unit_price || 0) * 100) / 100
    };
  });
}
async function recalculate(c, items) { return require('./stockFifo').rebuild(c,items); }
const issueLot = value => {
  if (value == null || value === '' || value === 'FIFO') return null;
  if (typeof value !== 'string' || !/^(txn|opening):[1-9]\d*$/.test(value)) fail('Choose an available lot or Oldest first (FIFO).');
  return value;
};
async function create(db, data, userId, original) {
  data = referenceFields(data);
  await ensure(db);
  const qty=Number(data.quantity);
  if(!Number.isSafeInteger(qty)||qty<=0||qty>2147483647)fail('Enter a positive whole quantity.');
  if(data.unit_price!=null&&data.unit_price!==''&&(!Number.isFinite(Number(data.unit_price))||Number(data.unit_price)<0||qty*Number(data.unit_price)>999999999999.99))fail('Enter a valid purchase rate and value.');
  const selectedLot=data.transaction_type==='OUT'?issueLot(data.issue_lot_key):null;
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const items = await lockItems(c, [Number(data.item_id)]);
    await recalculate(c,items);
    const customerId = await customer(c, data.customer_id);
    const result = await original(c, data, userId);
    await c.query('UPDATE stock_transactions SET customer_id=?,issue_lot_key=? WHERE transaction_number=?', [customerId, selectedLot, result.transaction_number]);
    await recalculate(c, items);
    const [[saved]]=await c.query('SELECT * FROM stock_transactions WHERE transaction_number=?',[result.transaction_number]);
    await require('./stockFifo').attachTransactions(c,[saved]);
    await c.commit();
    return saved;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
async function edit(db, id, data, user) {
  data = referenceFields(data);
  if (Number(user.role_id) !== 1 && user.portal_role !== 'finance') fail('Only Super Admin and Finance can edit stock transactions.', 403);
  await ensure(db);
  const [[initial]] = await db.query('SELECT * FROM stock_transactions WHERE id=?', [id]);
  if (!initial) fail('Transaction not found.', 404);
  const qty = Number(data.quantity),
    price = Number(data.unit_price),
    item = Number(data.item_id);
  if (!Number.isSafeInteger(qty) || qty < 0 || qty > 2147483647 || !Number.isFinite(price) || price < 0 || price > 9999999999.99 || !Number.isSafeInteger(item) || item <= 0) fail('Enter a valid item, whole quantity (0 or more), and unit price.');
  if (!['IN', 'OUT'].includes(data.transaction_type)) fail('Choose Stock IN or Stock OUT.');
  if (!['PURCHASE', 'LEAD', 'PROJECT', 'ADJUSTMENT', 'RETURN', 'DAMAGE'].includes(data.reference_type)) fail('Choose a reference type.');
  if (data.quantity === '' || data.quantity == null || data.unit_price === '' || data.unit_price == null) fail('Enter a quantity and unit price.');
  if (qty * price > 999999999999.99) fail('Transaction value is too large.');
  const date = String(data.created_at || '');
  if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(date) || !Number.isFinite(Date.parse(date))) fail('Enter a valid transaction date and time.');
  if (new Date(date.slice(0, 10) + 'T00:00:00Z').toISOString().slice(0, 10) !== date.slice(0, 10)) fail('Enter a valid calendar date.');
  for (const [key, max] of Object.entries({
    reference_number: 100,
    vendor_name: 200,
    vendor_invoice: 100,
    notes: 10000,
    reason: 1000
  })) if (data[key] != null && typeof data[key] === 'object' || String(data[key] || '').length > max) fail(`${key.replaceAll('_', ' ')} is too long or invalid.`);
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const items = await lockItems(c, [...new Set([Number(initial.item_id), item])].sort((a, b) => a - b));
    const [[before]] = await c.query('SELECT * FROM stock_transactions WHERE id=? FOR UPDATE', [id]);
    if (Number(before.item_id) !== Number(initial.item_id) || Number(data.edit_version) !== Number(before.edit_version)) fail('This transaction changed. Reload it before editing.', 409);
    await recalculate(c,items);
    if(before.transaction_type==='IN'){
      const [[used]]=await c.query('SELECT COALESCE(SUM(quantity),0) AS issued FROM stock_issue_lines WHERE lot_key=?',[`txn:${before.id}`]);
      if(Number(used.issued)>0&&(qty<Number(used.issued)||data.transaction_type!=='IN'||item!==Number(before.item_id)))fail(`This lot has already issued ${used.issued} units. Stock IN cannot be reduced below that or moved to another item/type.`);
    }
    const selectedLot=data.transaction_type==='OUT'?issueLot(data.issue_lot_key===undefined?before.issue_lot_key:data.issue_lot_key):null;
    const customerId = Number(data.customer_id) === Number(before.customer_id) && before.customer_id ? before.customer_id : await customer(c, data.customer_id);
    await c.query('UPDATE stock_transactions SET item_id=?,transaction_type=?,quantity=?,unit_price=?,reference_type=?,reference_number=?,reference_id=?,vendor_name=?,vendor_invoice=?,customer_id=?,notes=?,created_at=?,issue_lot_key=?,edit_version=edit_version+1 WHERE id=?', [item, data.transaction_type, qty, price, data.reference_type, data.reference_number || null, data.reference_id || null, data.vendor_name || null, data.vendor_invoice || null, customerId, data.notes || null, date.replace('T', ' '), selectedLot, id]);
    await recalculate(c, items);
    const [[after]] = await c.query('SELECT * FROM stock_transactions WHERE id=?', [id]);
    await require('./stockFifo').attachTransactions(c,[after]);
    await c.query('INSERT INTO stock_transaction_edits(transaction_id,edited_by,before_json,after_json,reason) VALUES (?,?,?,?,?)', [id, user.id, JSON.stringify(before), JSON.stringify(after), String(data.reason || '').trim() || null]);
    await c.commit();
    return after;
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
async function history(db, id) {
  await ensure(db);
  const [rows] = await db.query('SELECT e.*,u.full_name AS edited_by_name FROM stock_transaction_edits e LEFT JOIN users u ON u.id=e.edited_by WHERE transaction_id=? ORDER BY e.id DESC', [id]);
  return rows.map(r => ({
    ...r,
    before: JSON.parse(r.before_json),
    after: JSON.parse(r.after_json),
    before_json: undefined,
    after_json: undefined
  }));
}
async function lookup(db, query = {}) {
  const search = String(query.search || '').slice(0, 150),
    offset = Math.max(0, Number.parseInt(query.offset, 10) || 0);
  const [rows] = await db.query("SELECT id,customer_name,mobile_number,city FROM customers WHERE LOWER(status) NOT IN ('archived','deleted') AND (customer_name LIKE ? OR mobile_number LIKE ?) ORDER BY customer_name,id LIMIT 21 OFFSET ?", ['%' + search + '%', '%' + search + '%', offset]);
  const data = rows.slice(0, 20);
  for (const row of data) {
    const [projects] = await db.query('SELECT project_number AS project_code FROM projects WHERE customer_id=? AND is_deleted=0 LIMIT 2', [row.id]);
    row.project_code = projects.length === 1 ? projects[0].project_code : null;
  }
  return {
    rows: data,
    has_more: rows.length > 20
  };
}
module.exports = {
  ensure,
  referenceFields,
  create,
  edit,
  history,
  lookup,
  replay,
  lockItems,
  recalculate
};
