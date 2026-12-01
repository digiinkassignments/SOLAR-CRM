const ready = new WeakSet();
async function ensure(db) {
  if (ready.has(db)) return;
  await db.query(`CREATE TABLE IF NOT EXISTS gst_change_audit (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, document_type VARCHAR(20) NOT NULL,
    document_id INT NOT NULL, gst_applicable TINYINT(1) NOT NULL,
    gst_mode VARCHAR(32) NULL, reason VARCHAR(500) NULL, changed_by INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    KEY idx_gst_audit_document(document_type, document_id)
  ) ENGINE=InnoDB`);
  ready.add(db);
}
async function record(db, type, id, data, userId) {
  await ensure(db);
  await db.query('INSERT INTO gst_change_audit(document_type,document_id,gst_applicable,gst_mode,reason,changed_by) VALUES (?,?,?,?,?,?)', [type, id, data.gst_applicable ? 1 : 0, data.gst_mode || null, data.gst_applicable ? null : data.gst_off_reason || null, userId || null]);
}
module.exports = { ensure, record };
