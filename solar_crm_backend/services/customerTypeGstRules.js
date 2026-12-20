const ready = new WeakMap();
const TYPES = ['Commercial', 'Residential', 'Industrial'];

function invalid(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

async function ensure(db) {
  if (!ready.has(db)) {
    ready.set(db, (async () => {
      await db.query(`CREATE TABLE IF NOT EXISTS crm_customer_type_gst_rules (
        customer_type VARCHAR(24) PRIMARY KEY,
        gst_applicable TINYINT(1) NOT NULL,
        enabled TINYINT(1) NOT NULL DEFAULT 1,
        version INT NOT NULL DEFAULT 1,
        ca_acknowledged_by BIGINT NULL,
        ca_acknowledged_name VARCHAR(150) NULL,
        ca_acknowledged_at DATETIME NULL,
        updated_by BIGINT NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB`);
      await db.query(`CREATE TABLE IF NOT EXISTS crm_customer_type_gst_rule_audit (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        customer_type VARCHAR(24) NOT NULL,
        old_value JSON NOT NULL,
        new_value JSON NOT NULL,
        reason VARCHAR(1000) NOT NULL,
        actor_id BIGINT NOT NULL,
        actor_name VARCHAR(150) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_gst_rule_history (customer_type, id)
      ) ENGINE=InnoDB`);
      // Residential is proposed but inactive until a Super Admin records CA confirmation.
      await db.query(`INSERT IGNORE INTO crm_customer_type_gst_rules
        (customer_type, gst_applicable, enabled) VALUES
        ('Commercial',1,1),('Residential',0,0),('Industrial',1,1)`);
    })().catch(error => { ready.delete(db); throw error; }));
  }
  await ready.get(db);
}

async function list(db) {
  await ensure(db);
  const [rows] = await db.query(`SELECT *, DATE_FORMAT(ca_acknowledged_at, '%Y-%m-%dT%H:%i:%sZ') AS ca_acknowledged_at, DATE_FORMAT(updated_at, '%Y-%m-%dT%H:%i:%sZ') AS updated_at FROM crm_customer_type_gst_rules ORDER BY FIELD(customer_type,?,?,?)`, TYPES);
  return rows.map(row => ({
    ...row,
    gst_applicable: Boolean(row.gst_applicable),
    enabled: Boolean(row.enabled),
    ca_acknowledged: Boolean(row.ca_acknowledged_at),
  }));
}

function validate(type, body) {
  if (!TYPES.includes(type)) invalid('Choose a supported customer type.');
  if (!body || typeof body !== 'object' || Array.isArray(body)) invalid('Enter the GST rule details.');
  if (typeof body.gst_applicable !== 'boolean') invalid('Choose Charged or Not charged.');
  if (!Number.isSafeInteger(body.version) || body.version < 1) invalid('Refresh the rules before saving.');
  if (body.reason != null && typeof body.reason !== 'string') invalid('Enter a text reason.');
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length > 1000) invalid('Enter a reason of up to 1,000 characters.');
  return reason;
}

async function update(db, type, body, user) {
  if (Number(user.role_id) !== 1) invalid('Only Super Admin can change GST rules.', 403);
  const reason = validate(type, body);
  await ensure(db);
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[previous]] = await connection.query('SELECT * FROM crm_customer_type_gst_rules WHERE customer_type=? FOR UPDATE', [type]);
    if (Number(previous.version) !== body.version) invalid('This rule changed in another session. Refresh before saving.', 409);
    const needsAcknowledgement = type === 'Residential' && !body.gst_applicable && !previous.ca_acknowledged_at;
    const name = typeof body.acknowledgement_name === 'string' ? body.acknowledgement_name.trim() : '';
    if (needsAcknowledgement && (body.ca_confirmed !== true || !name || name.length > 150)) {
      invalid('Confirm that the company has checked residential GST treatment with its CA and enter your name.');
    }
    if (Boolean(previous.gst_applicable) === body.gst_applicable && previous.enabled && !needsAcknowledgement) {
      invalid('This rule is already saved.');
    }
    const [[actor]] = await connection.query('SELECT full_name FROM users WHERE id=?', [user.id]);
    await connection.query(`UPDATE crm_customer_type_gst_rules SET
      gst_applicable=?, enabled=1, version=version+1, updated_by=?, updated_at=UTC_TIMESTAMP(),
      ca_acknowledged_by=IF(?, ?, ca_acknowledged_by),
      ca_acknowledged_name=IF(?, ?, ca_acknowledged_name),
      ca_acknowledged_at=IF(?, UTC_TIMESTAMP(), ca_acknowledged_at)
      WHERE customer_type=?`, [body.gst_applicable ? 1 : 0, user.id,
      needsAcknowledgement, user.id, needsAcknowledgement, name, needsAcknowledgement, type]);
    const [[current]] = await connection.query('SELECT * FROM crm_customer_type_gst_rules WHERE customer_type=?', [type]);
    await connection.query(`INSERT INTO crm_customer_type_gst_rule_audit
      (customer_type, old_value, new_value, reason, actor_id, actor_name, created_at) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP())`,
    [type, JSON.stringify(previous), JSON.stringify(current), reason, user.id,
      String(actor?.full_name || `User ${user.id}`).slice(0, 150)]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  return list(db);
}

function handler(action) {
  return async (req, res, next) => {
    try {
      if (Number(req.user.role_id) !== 1) invalid('Only Super Admin can access GST rule settings.', 403);
      if (action === 'update') return res.json({ success: true, data: await update(req.db, req.params.type, req.body, req.user) });
      if (action === 'audit') {
        await ensure(req.db);
        const before = Number(req.query.before || 0);
        if (!Number.isSafeInteger(before) || before < 0) invalid('Invalid history cursor.');
        const [rows] = await req.db.query(`SELECT *, DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') AS created_at FROM crm_customer_type_gst_rule_audit
          ${before ? 'WHERE id<?' : ''} ORDER BY id DESC LIMIT 21`, before ? [before] : []);
        const data = rows.slice(0, 20);
        return res.json({ success: true, data, next_cursor: rows.length > 20 ? data.at(-1).id : null });
      }
      res.json({ success: true, data: await list(req.db), quotation_integration: true, invoice_integration: true });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ success: false, message: error.message });
      next(error);
    }
  };
}

module.exports = { TYPES, ensure, list, update, validate, handler };
