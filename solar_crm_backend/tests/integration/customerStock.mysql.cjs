const assert = require('node:assert/strict'),
  path = require('node:path');
if (process.env.RUN_CUSTOMER_STOCK_QA !== '1') {
  console.log('Set RUN_CUSTOMER_STOCK_QA=1 for isolated QA.');
  process.exit(0);
}
const root = process.argv[2] || path.resolve(__dirname, '../..');
require(path.join(root, 'node_modules/dotenv')).config({
  path: process.env.QA_ENV_PATH || path.join(root, '.env'),
  quiet: true
});
const mysql = require(path.join(root, 'node_modules/mysql2/promise'));
const name = 'qa_customer_stock_' + Date.now();
let admin, db;
let checks = 0;
const check = (condition, label) => {
  assert.ok(condition, label);
  checks++;
};
(async () => {
  admin = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 3306
  });
  await admin.query(`CREATE DATABASE ${name}`);
  const [tables] = await admin.query('SHOW TABLES FROM db_client_001');
  for (const row of tables) {
    const table = Object.values(row)[0];
    if (!/^crm_audit_/.test(table)) await admin.query(`CREATE TABLE ${name}.\`${table}\` LIKE db_client_001.\`${table}\``);
  }
  db = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: name,
    port: Number(process.env.DB_PORT) || 3306,
    connectionLimit: 5
  });
  async function seed(table, values) {
    const [cols] = await db.query(`SHOW COLUMNS FROM \`${table}\``);
    const data = {
      ...values
    };
    for (const c of cols) if (c.Null === 'NO' && c.Default === null && !/auto_increment|GENERATED/i.test(c.Extra) && !(c.Field in data)) data[c.Field] = c.Type.startsWith('enum(') ? c.Type.match(/'([^']+)'/)[1] : /date|timestamp/.test(c.Type) ? '2026-12-09' : /int|decimal|float|double/.test(c.Type) ? 0 : /json/.test(c.Type) ? '{}' : `QA-${values.id}-${c.Field}`.slice(0, Number(c.Type.match(/\((\d+)\)/)?.[1] || 100));
    await db.query(`INSERT INTO \`${table}\` SET ?`, [data]);
  }
  for (const [id, role_name] of [[1, 'Super Admin'], [2, 'Manager'], [3, 'Sales'], [8, 'Finance'], [9, 'Application Manager']]) await seed('roles', {
    id,
    role_name,
    is_system: 1,
    status: 'Active'
  });
  for (const [id, role_id, manager_id] of [[1, 1, null], [2, 2, null], [3, 3, 2], [4, 3, null], [8, 8, null], [9, 9, null]]) await seed('users', {
    id,
    role_id,
    manager_id,
    full_name: 'User ' + id,
    email: `qa${id}@invalid.test`,
    status: 'Active',
    is_deleted: 0
  });
  for (let id = 1; id <= 25; id++) await seed('customers', {
    id,
    customer_code: 'CUST-2026-' + id,
    customer_name: 'Customer ' + String(id).padStart(2, '0'),
    mobile_number: String(9876500000 + id),
    assigned_to: id === 1 ? 3 : 4,
    created_by: 4,
    city: 'Udaipur'
  });
  await seed('projects', {
    id: 1,
    project_number: 'PROJ-2026-1',
    customer_id: 1,
    customer_name: 'Customer 01',
    is_deleted: 0
  });
  await seed('stock_categories', {
    id: 1,
    name: 'Solar',
    slug: 'solar'
  });
  for (const id of [1, 2]) await seed('stock_items', {
    id,
    category_id: 1,
    item_code: 'ITEM-' + id,
    name: 'Item ' + id,
    current_stock: 0,
    reserved_stock: 0,
    unit_price: 10
  });
  require.cache[require.resolve(path.join(root, 'config/db'))] = {
    exports: {
      db
    }
  };
  const stock = require(path.join(root, 'models/stockModel')),
    corrections = require(path.join(root, 'services/stockCorrections'));
  let lookup = await corrections.lookup(db, {});
  check(lookup.rows.length === 20 && lookup.has_more, '20 customer lookup pagination');
  check(lookup.rows[0].project_code === 'PROJ-2026-1', 'single project autofill');
  check((await corrections.lookup(db, {
    offset: 20
  })).rows.length === 5, 'load more customers');
  const a = await stock.createTransaction(db, {
    item_id: 1,
    transaction_type: 'IN',
    quantity: 100,
    unit_price: 10,
    customer_id: 1
  }, 1);
  const b = await stock.createTransaction(db, {
    item_id: 1,
    transaction_type: 'OUT',
    reference_type: 'PROJECT',
    reference_number: 'PROJ-2026-1',
    customer_id: 1,
    quantity: 20,
    unit_price: 10
  }, 1);
  await db.query("UPDATE stock_transactions SET created_at=CASE WHEN transaction_type='IN' THEN '2026-12-09 11:00:00' ELSE '2026-12-09 12:00:00' END");
  let [[row]] = await db.query('SELECT * FROM stock_transactions WHERE transaction_number=?', [a.transaction_number]);
  const payload = {
    ...row,
    quantity: 90,
    created_at: '2026-12-09 10:00:00',
    reference_type: 'PURCHASE'
  };
  await corrections.edit(db, row.id, payload, {
    id: 8,
    role_id: 8,
    portal_role: 'finance'
  });
  let [[item]] = await db.query('SELECT * FROM stock_items WHERE id=1');
  check(item.current_stock === 70, 'stock replay current total');
  let [[out]] = await db.query('SELECT * FROM stock_transactions WHERE transaction_number=?', [b.transaction_number]);
  check(out.quantity_before === 90 && out.quantity_after === 70, 'later entry replay');
  check((await corrections.history(db, row.id)).length === 1, 'immutable old/new history');
  await assert.rejects(() => corrections.edit(db, row.id, {
    ...payload,
    edit_version: 1,
    quantity: 10
  }, {
    id: 1,
    role_id: 1
  }), /negative|already issued|insufficient stock/);
  checks++;
  [[item]] = await db.query('SELECT * FROM stock_items WHERE id=1');
  check(item.current_stock === 70, 'failed correction rolled back');
  await assert.rejects(() => corrections.edit(db, row.id, {
    ...payload,
    edit_version: 1
  }, {
    id: 2,
    role_id: 2
  }), /Only Super Admin/);
  checks++;
  await assert.rejects(() => corrections.edit(db, row.id, payload, {
    id: 1,
    role_id: 1
  }), /Reload/);
  checks++;
  // Moving the outgoing entry recalculates both items and rejects insufficient target stock.
  await assert.rejects(() => corrections.edit(db, out.id, {
    ...out,
    item_id: 2,
    created_at: '2026-12-09 11:00:00'
  }, {
    id: 1,
    role_id: 1
  }), /negative|already issued|insufficient stock/);
  checks++;
  await stock.createTransaction(db, {
    item_id: 2,
    transaction_type: 'IN',
    quantity: 50
  }, 1);
  // Keep the receipt before the historical issue, independent of today's date.
  await db.query("UPDATE stock_transactions SET created_at='2026-12-09 11:00:00' WHERE item_id=2 AND transaction_type='IN'");
  await corrections.edit(db, out.id, {
    ...out,
    item_id: 2,
    created_at: '2026-12-09 23:59:59'
  }, {
    id: 1,
    role_id: 1
  });
  const [balances] = await db.query('SELECT current_stock FROM stock_items ORDER BY id');
  check(balances[0].current_stock === 90 && balances[1].current_stock === 30, 'item move replays both ledgers');
  [[out]] = await db.query('SELECT * FROM stock_transactions WHERE id=?', [out.id]);
  await corrections.edit(db, out.id, {
    ...out,
    quantity: 0,
    created_at: '2026-12-09 23:59:59'
  }, {
    id: 1,
    role_id: 1
  });
  [[item]] = await db.query('SELECT * FROM stock_items WHERE id=2');
  check(item.current_stock === 50, 'zero quantity neutralizes entry');
  const [[currentReceipt]] = await db.query('SELECT * FROM stock_transactions WHERE transaction_number=?', [a.transaction_number]);
  const racePayload = {
    ...currentReceipt,
    created_at: '2026-12-09 10:00:00',
    reference_type: 'PURCHASE',
    quantity: 91,
    transaction_number: 'FORGED',
    created_by: 99
  };
  const race = await Promise.allSettled([corrections.edit(db, currentReceipt.id, racePayload, {
    id: 1,
    role_id: 1
  }), corrections.edit(db, currentReceipt.id, {
    ...racePayload,
    quantity: 92
  }, {
    id: 1,
    role_id: 1
  })]);
  check(race.filter(r => r.status === 'fulfilled').length === 1 && race.filter(r => r.status === 'rejected' && r.reason.status === 409).length === 1, 'concurrent corrections reject stale version');
  const [[afterRace]] = await db.query('SELECT * FROM stock_transactions WHERE id=?', [currentReceipt.id]);
  check(afterRace.created_by === 1 && afterRace.transaction_number === a.transaction_number, 'creator and transaction number cannot be changed');
  const report = await stock.getStockReport(db);
  check(!!report, 'valuation report remains available');
  const imported=await stock.bulkImportItems(db,[{item_code:'ITEM-2',name:'Item 2',category_id:1,quantity:3}],1);
  const [[afterImport]]=await db.query('SELECT current_stock FROM stock_items WHERE id=2');
  check(afterImport.current_stock===53,'bulk stock additions use the same locked ledger');
  const deletion = require(path.join(root, 'services/customerDeletion')),
    workspace = require(path.join(root, 'services/customerWorkspace'));
  await workspace.ensure(db);
  await require(path.join(root,'models/loanModel')).ensureLoanTables(db);
  await seed('leads', {
    id: 1,
    lead_code: 'LD-QA-1',
    customer_id: 1,
    customer_name: 'Customer 01',
    mobile_number: '9876500001',
    status: 'Won',
    is_deleted: 0,
    assigned_to: 3
  });
  await seed('invoices', {
    id: 1,
    invoice_number: 'INV-QA-1',
    customer_id: 1,
    lead_id: 1,
    customer_name: 'Customer 01',
    gross_total: 180000,
    amount_paid: 20000,
    balance_due: 160000,
    status: 'Sent'
  });
  await seed('invoice_payments', {
    id: 1,
    invoice_id: 1,
    amount: 20000,
    payment_date: '2026-12-09',
    payment_mode: 'Cash'
  });
  await seed('solar_loans', {
    id: 1,
    customer_id: 1,
    lead_id: 1,
    project_id: 1,
    customer_name: 'Customer 01',
    bank_name: 'QA Bank'
  });
  await seed('subsidy_applications', {
    id: 1,
    lead_id: 1,
    consumer_number: 'QA-123'
  });
  const financialTables = ['projects', 'invoices', 'invoice_payments', 'solar_loans', 'subsidy_applications', 'leads', 'stock_transactions'];
  const before = {};
  for (const t of financialTables) {
    const [rows] = await db.query(`SELECT * FROM ${t}`);
    before[t] = JSON.stringify(rows);
  }
  const warning = await deletion.preview(db, 1, {
    id: 8,
    role_id: 8,
    portal_role: 'finance'
  }, 1);
  check(warning.open_projects === 1 && warning.balance_due > 0, 'deletion preview warns without blocking');
  await deletion.archive(db, 1, {}, {
    id: 8,
    role_id: 8,
    portal_role: 'finance'
  }, 1);
  const [[customer]] = await db.query('SELECT status FROM customers WHERE id=1');
  check(customer.status === 'Archived', 'customer soft deleted');
  for (const t of financialTables) {
    const [rows] = await db.query(`SELECT * FROM ${t}`);
    check(JSON.stringify(rows) === before[t], t + ' unchanged on deletion');
  }
  const stockRows = await stock.getTransactions(db, {});
  check(stockRows.transactions.some(row=>Number(row.customer_id)===1&&row.customer_name === 'Customer deleted'), 'stock linked label reflects deletion');
  const invoiceModel = require(path.join(root, 'models/invoiceModel'));
  const invoice = await invoiceModel.getInvoiceById(1, db);
  check(invoice.customer_name === 'Customer deleted', 'invoice label reflects deletion');
  check(!(await corrections.lookup(db, {})).rows.some(r => r.id === 1), 'deleted customer hidden from lookup');
  await assert.rejects(() => workspace.accessibleCustomer(db, 1, {
    id: 8,
    role_id: 8,
    portal_role: 'finance'
  }), /not found/);
  checks++;
  await assert.rejects(() => deletion.restore(db, 1, {
    id: 2,
    role_id: 2
  }), /Only Super Admin/);
  checks++;
  await deletion.restore(db, 1, {
    id: 1,
    role_id: 1
  });
  check((await db.query('SELECT status FROM customers WHERE id=1'))[0][0].status === 'Active', 'restore preserves customer');
  await assert.rejects(() => deletion.archive(db, 2, {}, {
    id: 2,
    role_id: 2
  }, 1), /not found/);
  checks++;
  const model = require(path.join(root, 'models/customerModel'));
  const finance = await model.getCustomers({
    directory: true,
    workspace_scope: 'mine',
    portal_role: 'finance',
    role_id: 8,
    user_id: 8
  }, db);
  check(finance.length === 25, 'finance sees all regardless requested mine scope');
  const manager = await model.getCustomers({
    directory: true,
    role_id: 2,
    user_id: 2
  }, db);
  check(manager.length === 25, 'manager sees the complete active company customer directory');
  await deletion.archive(db, 1, {}, {
    id: 9,
    role_id: 9,
    portal_role: 'application-manager'
  }, 1);
  await assert.rejects(() => deletion.permanentlyDelete(db, 1, {
    id: 8,
    role_id: 8,
    portal_role: 'finance'
  }), /Only Super Admin/);
  checks++;
  await deletion.permanentlyDelete(db, 1, {
    id: 1,
    role_id: 1
  });
  check((await db.query('SELECT status FROM customers WHERE id=1'))[0][0].status === 'Deleted', 'permanent tombstone preserves financial links');
  console.log(JSON.stringify({
    checks,
    isolated: true,
    result: 'PASS'
  }));
})().catch(e => {
  console.error(e.stack);
  process.exitCode = 1;
}).finally(async () => {
  if (db) await db.end();
  if (admin) {
    await admin.query(`DROP DATABASE IF EXISTS ${name}`);
    await admin.end();
  }
  process.exit(process.exitCode || 0);
});
