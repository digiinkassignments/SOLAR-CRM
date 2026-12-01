const TABLE_SQL = `CREATE TABLE IF NOT EXISTS report_export_audit (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  job_id VARCHAR(80) NOT NULL,
  user_id BIGINT NULL,
  action VARCHAR(20) NOT NULL,
  export_type VARCHAR(40) NOT NULL,
  status VARCHAR(20) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_report_export_audit_job (job_id),
  KEY idx_report_export_audit_user (user_id),
  KEY idx_report_export_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`;

async function ensure(db) { await db.query(TABLE_SQL); }
async function record(db, { jobId, userId, action, exportType, status }) {
  try {
    await ensure(db);
    await db.query('INSERT INTO report_export_audit(job_id,user_id,action,export_type,status) VALUES (?,?,?,?,?)', [jobId, userId || null, action, exportType || 'executive', status || null]);
  } catch (error) { console.error('Report export audit error:', error.message); }
}
async function list(db, userId) {
  await ensure(db);
  const [rows] = await db.query('SELECT id,job_id,user_id,action,export_type,status,created_at FROM report_export_audit WHERE user_id=? ORDER BY id DESC LIMIT 200', [userId]);
  return rows;
}
module.exports = { ensure, record, list };
