const history = require('./quotationBomHistory');
async function report(db, user, query, portalRole) {
  const cursor = Number(query.after || 0);
  const limit = Math.min(200, Number(query.limit || 100));
  if (!Number.isSafeInteger(cursor) || cursor < 0 || !Number.isInteger(limit) || limit < 1) throw Object.assign(new Error('Invalid report page.'), { status: 400 });
  let scope = '';
  const params = [cursor];
  if (Number(user.role_id) !== 1 && portalRole !== 'finance') {
    if (Number(user.role_id) === 2) {
      scope = ' AND q.lead_id IN (SELECT l.id FROM leads l JOIN users u ON u.id=l.assigned_to WHERE l.is_deleted=0 AND u.manager_id=? AND u.role_id=3 AND u.is_deleted=0)';
      params.push(user.id);
    } else if (Number(user.role_id) === 3) {
      scope = ' AND (q.created_by=? OR q.lead_id IN (SELECT id FROM leads WHERE assigned_to=?))';
      params.push(user.id, user.id);
    } else throw Object.assign(new Error('Forbidden'), { status: 403 });
  }
  const [rows] = await db.query(`SELECT q.* FROM quotations q WHERE q.id>?${scope} ORDER BY q.id LIMIT ?`, [...params, limit + 1]);
  const hasMore = rows.length > limit;
  const batch = rows.slice(0, limit);
  const flagged = batch.map(row => ({ id: row.id, quotation_number: row.quotation_number, customer_name: row.customer_name, status: row.status, revision_number: row.revision_number || 1, created_at: row.created_at, reasons: history.issues(row), original_input_available: Boolean(row.bom_confirmation_json && row.panel_wattage_wp) })).filter(row => row.reasons.length).map(row => ({ ...row, manual_review_required: true }));
  return { rows: flagged, scanned: batch.length, next_cursor: batch.at(-1)?.id || cursor, has_more: hasMore };
}
module.exports = { report };
