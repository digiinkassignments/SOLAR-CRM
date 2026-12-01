// Schema preparation stays outside financial transactions. All writes below use the caller's connection.
const ready = new WeakMap();

async function ensure(db) {
  if (!ready.has(db)) ready.set(db, (async () => {
    await require('./invoiceModel').ensureInvoiceTables(db);
    await require('../utils/ensureTaxColumns')(db, 'invoices');
    await require('../services/quotationGstPolicy').ensure(db);
    for (const [name, definition] of [
      ['customer_type', 'VARCHAR(24) NULL'], ['customer_id', 'INT NULL'],
      ['billing_version', 'INT NOT NULL DEFAULT 1'], ['gst_policy_json', 'LONGTEXT NULL'],
      ['gst_exception', 'TINYINT NOT NULL DEFAULT 0'], ['gst_override_reason', 'VARCHAR(1000) NULL'],
      ['replaces_invoice_id', 'INT NULL'], ['issued_at', 'DATETIME NULL'],
      ['creation_request_key', 'VARCHAR(80) NULL UNIQUE'], ['creation_request_hash', 'CHAR(64) NULL'],
    ]) {
      try { await db.query(`ALTER TABLE invoices ADD COLUMN ${name} ${definition}`); }
      catch (e) { if (e.code !== 'ER_DUP_FIELDNAME') throw e; }
    }
    await db.query(`CREATE TABLE IF NOT EXISTS crm_invoice_billing_settings (
      id INT PRIMARY KEY, non_gst_title VARCHAR(40) NOT NULL DEFAULT 'Invoice',
      version INT NOT NULL DEFAULT 1, updated_by INT NULL, updated_at DATETIME NULL
    ) ENGINE=InnoDB`);
    await db.query('INSERT IGNORE INTO crm_invoice_billing_settings(id) VALUES(1)');
    await db.query(`CREATE TABLE IF NOT EXISTS crm_billing_sequences (
      series VARCHAR(20) NOT NULL, year INT NOT NULL, sequence_value INT NOT NULL,
      PRIMARY KEY(series,year)
    ) ENGINE=InnoDB`);
    await db.query(`CREATE TABLE IF NOT EXISTS crm_invoice_billing_audit (
      id BIGINT AUTO_INCREMENT PRIMARY KEY, invoice_id INT NULL, actor_id INT NOT NULL,
      action VARCHAR(40) NOT NULL, reason VARCHAR(1000) NOT NULL,
      old_value LONGTEXT NULL, new_value LONGTEXT NOT NULL, created_at DATETIME NOT NULL,
      KEY invoice_audit(invoice_id,id)
    ) ENGINE=InnoDB`);
    // Reuse the customer ledger's credit-note source: a credit must be counted exactly once.
    await db.query(`CREATE TABLE IF NOT EXISTS customer_credit_notes (
      id INT AUTO_INCREMENT PRIMARY KEY, customer_id INT NULL, invoice_id INT NOT NULL,
      amount DECIMAL(12,2) NOT NULL, credit_date DATE NOT NULL, reference VARCHAR(100) NOT NULL,
      recorded_by INT NOT NULL, request_key VARCHAR(80) NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, KEY credit_customer(customer_id)
    ) ENGINE=InnoDB`);
    const [[customerColumn]] = await db.query("SHOW COLUMNS FROM customer_credit_notes LIKE 'customer_id'");
    if (customerColumn.Null === 'NO') await db.query('ALTER TABLE customer_credit_notes MODIFY customer_id INT NULL');
    for (const [name, definition] of [
      ['credit_number', 'VARCHAR(50) NULL UNIQUE'], ['public_token', 'VARCHAR(64) NULL UNIQUE'],
      ['reason', 'VARCHAR(1000) NULL'], ['snapshot_json', 'LONGTEXT NULL'], ['request_hash', 'CHAR(64) NULL'],
    ]) {
      try { await db.query(`ALTER TABLE customer_credit_notes ADD COLUMN ${name} ${definition}`); }
      catch (e) { if (e.code !== 'ER_DUP_FIELDNAME') throw e; }
    }
  })().catch(e => { ready.delete(db); throw e; }));
  return ready.get(db);
}

async function save(db, values, id = null) {
  const keys = Object.keys(values);
  if (id) {
    await db.query(`UPDATE invoices SET ${keys.map(key => `${key}=?`).join(',')} WHERE id=?`, [...keys.map(key => values[key]), id]);
    return Number(id);
  }
  const [result] = await db.query(`INSERT INTO invoices (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`, keys.map(key => values[key]));
  return result.insertId;
}

async function audit(db, id, user, action, reason, old, current) {
  await db.query(`INSERT INTO crm_invoice_billing_audit(invoice_id,actor_id,action,reason,old_value,new_value,created_at)
    VALUES(?,?,?,?,?,?,UTC_TIMESTAMP())`, [id, user.id, action, reason, old ? JSON.stringify(old) : null, JSON.stringify(current)]);
}

async function number(db, series) {
  const year = Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Kolkata', year: 'numeric' }).format(new Date()));
  // Seed each series independently from existing issued documents, then serialize concurrent allocations.
  const table = series.startsWith('CN') ? 'customer_credit_notes' : 'invoices';
  const column = table === 'invoices' ? 'invoice_number' : 'credit_number';
  const prefix = `${series}-${year}-`;
  // ON DUPLICATE KEY acquires an exclusive row lock immediately; INSERT IGNORE would
  // acquire shared duplicate-key locks that deadlock when concurrent callers upgrade them.
  await db.query('INSERT INTO crm_billing_sequences(series,year,sequence_value) VALUES(?,?,1000) ON DUPLICATE KEY UPDATE sequence_value=sequence_value', [series, year]);
  const [[row]] = await db.query('SELECT sequence_value FROM crm_billing_sequences WHERE series=? AND year=? FOR UPDATE', [series, year]);
  const [[existing]] = await db.query(`SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(${column},'-',-1) AS UNSIGNED)),1000) AS sequence_value FROM ${table} WHERE ${column} LIKE ?`, [`${prefix}%`]);
  const next = Math.max(Number(row.sequence_value), Number(existing.sequence_value), 1000) + 1;
  await db.query('UPDATE crm_billing_sequences SET sequence_value=? WHERE series=? AND year=?', [next, series, year]);
  return prefix + next;
}

async function credits(db, id) {
  const [[row]] = await db.query('SELECT COALESCE(SUM(amount),0) AS amount FROM customer_credit_notes WHERE invoice_id=?', [id]);
  return Math.round(Number(row.amount) * 100) / 100;
}

module.exports = { ensure, save, audit, number, credits };
