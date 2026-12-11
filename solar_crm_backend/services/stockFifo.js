const fail = message => {
  throw Object.assign(new Error(message), {
    status: 400
  });
};
const cents = value => value == null ? null : Math.round(Number(value) * 100);
const money = value => Number((value / 100).toFixed(2));

// Input rows must be in received/event time order, then stable transaction ID order.
// Rates use integer paise; weighted issue rates are display values, never valuation inputs.
function replay(rows, baseline, openingRate, itemId) {
  let stock = Number(baseline.opening_stock),
    reserved = Number(baseline.opening_reserved),
    lastRate = openingRate;
  if (stock < 0 || reserved < 0) fail('Opening stock or reservation is negative. Correct the existing ledger first.');
  const lots = [],
    allocations = [],
    transactions = [];
  const add = (key, row, quantity, rate) => lots.push({
    lot_key: key,
    item_id: itemId,
    transaction_id: row?.id || null,
    transaction_number: row?.transaction_number || 'Opening stock',
    received_at: row?.created_at || baseline.opening_date || rows[0]?.created_at || new Date(),
    unit_price: rate == null ? null : Number(rate),
    original_quantity: quantity,
    remaining_quantity: quantity
  });
  if (stock > 0) add(`opening:${itemId}`, null, stock, openingRate);
  for (const row of rows) {
    const before = stock,
      q = Number(row.quantity);
    let cost = 0;
    if (!Number.isSafeInteger(q) || q < 0) fail(`Invalid quantity in ${row.transaction_number}.`);
    const consume = quantity => {
      let left = quantity;
      const choices = row.issue_lot_key ? lots.filter(l => l.lot_key === row.issue_lot_key) : lots;
      for (const lot of choices) {
        if (left <= 0) break;
        const used = Math.min(left, lot.remaining_quantity);
        if (!used) continue;
        const lineCost = used * (cents(lot.unit_price) || 0);
        allocations.push({
          transaction_id: row.id,
          lot_key: lot.lot_key,
          quantity: used,
          unit_price: lot.unit_price,
          total_value: money(lineCost),
          transaction_number: lot.transaction_number,
          received_at: lot.received_at
        });
        lot.remaining_quantity -= used;
        left -= used;
        cost += lineCost;
      }
      if (left > 0) fail(`${row.transaction_number}: ${row.issue_lot_key ? 'the selected lot is unavailable or has insufficient stock at this date' : 'insufficient stock at this date'}. This change was not saved.`);
      stock -= quantity;
    };
    let price = row.unit_price;
    if (row.transaction_type === 'IN') {
      if (price != null && (!Number.isFinite(Number(price)) || Number(price) < 0)) fail(`Invalid lot rate in ${row.transaction_number}.`);
      add(`txn:${row.id}`, row, q, price);
      stock += q;
      if (q > 0) lastRate = price == null ? null : Number(price);
      cost = q * (cents(price) || 0);
    } else if (row.transaction_type === 'OUT') {
      consume(q);
      price = q ? money(cost / q) : 0;
    } else if (row.transaction_type === 'ADJUSTMENT') {
      const delta = Number(row.quantity_after) - Number(row.quantity_before);
      if (delta >= 0) {
        add(`txn:${row.id}`, row, delta, price);
        stock += delta;
        cost = delta * (cents(price) || 0);
      } else {
        consume(-delta);
        price = money(cost / -delta);
      }
    } else if (row.transaction_type === 'RESERVED') reserved += q;else if (row.transaction_type === 'RELEASED') reserved -= q;else fail(`Unknown stock event ${row.transaction_number}.`);
    if (stock < 0 || reserved < 0) fail(`${row.transaction_number}: stock or reservation would become negative.`);
    if (!Number.isSafeInteger(cost) || cost > 99999999999999) fail(`${row.transaction_number}: transaction cost exceeds the supported amount.`);
    transactions.push({
      ...row,
      quantity_before: before,
      quantity_after: stock,
      unit_price: price,
      total_value: ['IN', 'OUT', 'ADJUSTMENT'].includes(row.transaction_type) ? money(cost) : row.total_value
    });
  }
  return {
    lots,
    allocations,
    transactions,
    current_stock: stock,
    reserved_stock: reserved,
    last_purchase_rate: lastRate,
    stock_value: money(lots.reduce((sum, l) => sum + l.remaining_quantity * (cents(l.unit_price) || 0), 0))
  };
}
const ready = new WeakMap();
async function ensure(db) {
  if (!ready.has(db)) ready.set(db, (async () => {
    const [columns] = await db.query('SHOW COLUMNS FROM stock_transactions');
    if (!columns.some(c => c.Field === 'issue_lot_key')) try {
      await db.query('ALTER TABLE stock_transactions ADD COLUMN issue_lot_key VARCHAR(80) NULL');
    } catch (e) {
      if (e.code !== 'ER_DUP_FIELDNAME') throw e;
    }
    await db.query('CREATE TABLE IF NOT EXISTS stock_fifo_state (item_id INT PRIMARY KEY,opening_rate DECIMAL(12,2) NULL,stock_value DECIMAL(18,2) NOT NULL DEFAULT 0,last_purchase_rate DECIMAL(12,2) NULL) ENGINE=InnoDB');
    await db.query('CREATE TABLE IF NOT EXISTS stock_lots (lot_key VARCHAR(80) PRIMARY KEY,item_id INT NOT NULL,transaction_id INT NULL,transaction_number VARCHAR(50) NOT NULL,received_at DATETIME NOT NULL,unit_price DECIMAL(12,2) NULL,original_quantity INT NOT NULL,remaining_quantity INT NOT NULL,KEY item_lots(item_id,received_at)) ENGINE=InnoDB');
    await db.query('CREATE TABLE IF NOT EXISTS stock_issue_lines (transaction_id INT NOT NULL,lot_key VARCHAR(80) NOT NULL,quantity INT NOT NULL,unit_price DECIMAL(12,2) NULL,total_value DECIMAL(18,2) NOT NULL,PRIMARY KEY(transaction_id,lot_key),KEY lot_issues(lot_key)) ENGINE=InnoDB');
    await db.query('CREATE TABLE IF NOT EXISTS stock_opening_rate_edits (id BIGINT AUTO_INCREMENT PRIMARY KEY,item_id INT NOT NULL,before_rate DECIMAL(12,2) NULL,after_rate DECIMAL(12,2) NOT NULL,edited_by INT NOT NULL,edited_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB');
  })().catch(e => {
    ready.delete(db);
    throw e;
  }));
  return ready.get(db);
}
function openingRateFor(item, baseline, rows) {
  const receipt = [...rows].reverse().find(r => r.transaction_type === 'IN' && Number(r.quantity) > 0 && r.unit_price != null);
  return receipt ? Number(receipt.unit_price) : Number(item.unit_price) > 0 ? Number(item.unit_price) : Number(baseline.opening_price) > 0 ? Number(baseline.opening_price) : null;
}
async function rebuild(c, items) {
  const planned = [];
  for (const item of items) {
    const [[baseline]] = await c.query('SELECT * FROM stock_ledger_baselines WHERE item_id=?', [item.id]);
    const [rows] = await c.query('SELECT * FROM stock_transactions WHERE item_id=? ORDER BY created_at,id', [item.id]);
    await c.query('INSERT IGNORE INTO stock_fifo_state (item_id,opening_rate) VALUES (?,?)', [item.id, openingRateFor(item, baseline, rows)]);
    const [[state]] = await c.query('SELECT * FROM stock_fifo_state WHERE item_id=? FOR UPDATE', [item.id]);
    const result = replay(rows, {
      ...baseline,
      opening_date: rows[0]?.created_at || item.created_at
    }, state.opening_rate, item.id);
    planned.push({
      item,
      result
    });
  }
  if (!items.length) return;
  await c.query('DELETE l FROM stock_issue_lines l JOIN stock_transactions t ON t.id=l.transaction_id WHERE t.item_id IN (?)', [items.map(i => i.id)]);
  for (const {
    result
  } of planned) for (const row of result.transactions) await c.query('DELETE FROM stock_issue_lines WHERE transaction_id=?', [row.id]);
  await c.query('DELETE FROM stock_lots WHERE item_id IN (?)', [items.map(i => i.id)]);
  for (const {
    item,
    result
  } of planned) {
    for (const lot of result.lots) await c.query('INSERT INTO stock_lots SET ?', [lot]);
    for (const line of result.allocations) await c.query('INSERT INTO stock_issue_lines (transaction_id,lot_key,quantity,unit_price,total_value) VALUES (?,?,?,?,?)', [line.transaction_id, line.lot_key, line.quantity, line.unit_price, line.total_value]);
    for (const row of result.transactions) await c.query('UPDATE stock_transactions SET quantity_before=?,quantity_after=?,unit_price=?,total_value=? WHERE id=?', [row.quantity_before, row.quantity_after, row.unit_price, row.total_value, row.id]);
    await c.query('UPDATE stock_items SET current_stock=?,reserved_stock=?,unit_price=? WHERE id=?', [result.current_stock, result.reserved_stock, result.last_purchase_rate ?? 0, item.id]);
    await c.query('UPDATE stock_fifo_state SET stock_value=?,last_purchase_rate=? WHERE item_id=?', [result.stock_value, result.last_purchase_rate, item.id]);
  }
}
async function initialize(db) {
  const corrections = require('./stockCorrections');
  await corrections.ensure(db);
  const [missing] = await db.query('SELECT i.id FROM stock_items i LEFT JOIN stock_fifo_state f ON f.item_id=i.id WHERE f.item_id IS NULL ORDER BY i.id');
  for (const item of missing) {
    const c = await db.getConnection();
    try {
      await c.beginTransaction();
      await rebuild(c, await corrections.lockItems(c, [item.id]));
      await c.commit();
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
  }
}
async function lots(db, itemId) {
  await initialize(db);
  const [rows] = await db.query('SELECT * FROM stock_lots WHERE item_id=? ORDER BY received_at,transaction_id,lot_key', [itemId]);
  return rows;
}
async function attachItems(db, items) {
  if (!items.length) return items;
  const ids = items.map(i => i.id);
  const [states] = await db.query('SELECT * FROM stock_fifo_state WHERE item_id IN (?)', [ids]);
  const [lots] = await db.query('SELECT * FROM stock_lots WHERE item_id IN (?) ORDER BY received_at,transaction_id,lot_key', [ids]);
  for (const item of items) {
    Object.assign(item, states.find(s => Number(s.item_id) === Number(item.id)) || {});
    item.lots = lots.filter(l => Number(l.item_id) === Number(item.id));
  }
  return items;
}
async function attachTransactions(db, rows) {
  if (!rows.length) return rows;
  const [lines] = await db.query('SELECT l.*,lot.transaction_number,lot.received_at FROM stock_issue_lines l JOIN stock_lots lot ON lot.lot_key=l.lot_key WHERE l.transaction_id IN (?) ORDER BY lot.received_at,lot.transaction_id', [rows.map(r => r.id)]);
  for (const row of rows) {
    row.issue_lines = lines.filter(l => Number(l.transaction_id) === Number(row.id));
    row.issue_from = row.issue_lot_key || 'FIFO';
  }
  return rows;
}
async function setOpeningRate(db, itemId, body, user) {
  if (Number(user.role_id) !== 1 && user.portal_role !== 'finance') throw Object.assign(new Error('Only Super Admin and Finance can edit opening lot rates.'), {
    status: 403
  });
  const rate = Number(body.unit_price);
  if (body.unit_price == null || body.unit_price === '' || !Number.isFinite(rate) || rate < 0 || rate > 9999999999.99) fail('Enter a valid opening lot rate.');
  await initialize(db);
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const items = await require('./stockCorrections').lockItems(c, [Number(itemId)]);
    const [[state]] = await c.query('SELECT * FROM stock_fifo_state WHERE item_id=? FOR UPDATE', [itemId]);
    const expected = body.previous_rate == null || body.previous_rate === '' ? null : Number(body.previous_rate);
    if (state.opening_rate == null ? expected !== null : expected === null || cents(state.opening_rate) !== cents(expected)) throw Object.assign(new Error('Opening rate changed. Reload before editing.'), {
      status: 409
    });
    await c.query('UPDATE stock_fifo_state SET opening_rate=? WHERE item_id=?', [rate, itemId]);
    await rebuild(c, items);
    await c.query('INSERT INTO stock_opening_rate_edits (item_id,before_rate,after_rate,edited_by) VALUES (?,?,?,?)', [itemId, state.opening_rate, rate, user.id]);
    await c.commit();
    return {
      unit_price: rate
    };
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}
async function projectCost(db, project) {
  await initialize(db);
  const [[row]] = await db.query("SELECT COALESCE(SUM(total_value),0) AS material_cost,COUNT(*) AS material_issue_count FROM stock_transactions WHERE transaction_type='OUT' AND (TRIM(reference_number)=? OR ((reference_number IS NULL OR TRIM(reference_number)='') AND reference_type='PROJECT' AND reference_id=?))", [project.project_number, project.id]);
  return row;
}
module.exports = {
  ensure,
  replay,
  openingRateFor,
  rebuild,
  initialize,
  lots,
  attachItems,
  attachTransactions,
  setOpeningRate,
  projectCost
};
