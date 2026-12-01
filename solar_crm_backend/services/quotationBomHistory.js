const crypto = require('crypto');
const ready = new WeakMap();
const fields = ['system_capacity_kw', 'system_type', 'panel_brand', 'panel_type', 'panel_model', 'panel_wattage_wp', 'panel_count', 'panel_dcr', 'inverter_brand', 'inverter_model', 'inverter_capacity_kw', 'inverter_phase', 'structure_type', 'structure_remarks', 'equipment_confirmation_json', 'bom_lines_json', 'bom_confirmation_json', 'pricing_scope_json'];
async function ensure(db) {
  if (!ready.has(db)) ready.set(db, db.query(`CREATE TABLE IF NOT EXISTS quotation_bom_history (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, quotation_id INT NOT NULL, revision_number INT NOT NULL,
    snapshot_json LONGTEXT NOT NULL, snapshot_hash CHAR(64) NOT NULL,
    changes_json LONGTEXT NOT NULL, captured_by INT NULL,
    capture_kind VARCHAR(30) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY quotation_bom_revision (quotation_id, revision_number)
  )`).catch(error => { ready.delete(db); throw error; }));
  return ready.get(db);
}
function snapshot(row) {
  return Object.fromEntries(fields.map(field => [field, row[field] ?? null]));
}
async function capture(db, row, actor) {
  const revision = Number(row.revision_number || 1);
  const [existing] = await db.query('SELECT id FROM quotation_bom_history WHERE quotation_id=? AND revision_number=?', [row.id, revision]);
  if (existing.length) return; // Immutable: never replace a captured equipment revision.
  const [[previous]] = await db.query('SELECT snapshot_json FROM quotation_bom_history WHERE quotation_id=? AND revision_number<? ORDER BY revision_number DESC LIMIT 1', [row.id, revision]);
  const current = snapshot(row);
  const before = previous ? JSON.parse(previous.snapshot_json) : {};
  const changes = fields.filter(field => JSON.stringify(before[field] ?? null) !== JSON.stringify(current[field])).map(field => ({ field, old_value: before[field] ?? null, new_value: current[field] }));
  const serialized = JSON.stringify(current);
  await db.query('INSERT IGNORE INTO quotation_bom_history (quotation_id,revision_number,snapshot_json,snapshot_hash,changes_json,captured_by,capture_kind) VALUES (?,?,?,?,?,?,?)', [row.id, revision, serialized, crypto.createHash('sha256').update(serialized).digest('hex'), JSON.stringify(changes), actor, previous ? 'revision' : 'baseline']);
}
function issues(row) {
  const reasons = [];
  let bom, scope;
  const parse = (value, label) => {
    if (!value) return null;
    try { return typeof value === 'string' ? JSON.parse(value) : value; }
    catch { reasons.push(`${label} is invalid`); return null; }
  };
  bom = parse(row.bom_lines_json, 'Saved BOM');
  scope = parse(row.pricing_scope_json, 'Pricing/scope snapshot');
  if (!Array.isArray(bom)) reasons.push('Original reviewed BOM unavailable; PDF equipment cannot be reconstructed reliably');
  else {
    if (bom.some(line => !line || typeof line !== 'object')) reasons.push('Saved BOM contains invalid lines');
    if (!row.bom_confirmation_json) reasons.push('BOM approval not recorded');
    if (!bom.some(line => line?.include_in_pdf === true)) reasons.push('No included equipment lines');
    for (const line of bom.filter(line => line?.include_in_pdf === true)) {
      if (line.kind === 'panels' && (line.unit !== 'Nos' || Number(line.quantity) !== Number(row.panel_count))) reasons.push('Panel BOM unit/count differs from saved equipment');
      if (line.kind === 'structure' && line.quantity != null && (!['Set', 'LS'].includes(line.unit) || Number(line.quantity) !== 1)) reasons.push('Structure quantity/unit is suspicious');
    }
  }
  if (!(Number(row.panel_count) > 0) || !(Number(row.panel_wattage_wp) > 0)) reasons.push('Original panel count or wattage unavailable');
  if (!(Number(row.inverter_capacity_kw) > 0)) reasons.push('Actual inverter capacity unavailable');
  const statedInverter = String(row.inverter_model || row.inverter_brand || '').match(/\b(\d+(?:\.\d+)?)\s*kW\b/i);
  if (statedInverter && Number(row.inverter_capacity_kw) > 0 && Math.abs(Number(statedInverter[1]) - Number(row.inverter_capacity_kw)) > 0.001) reasons.push('Inverter text rating differs from saved inverter kW; verify original input');
  if (!scope) reasons.push('Linked turnkey pricing snapshot unavailable');
  else if (!Number.isFinite(Number(scope.price?.total_amount)) || Math.abs(Number(scope.price?.total_amount) - Number(row.total_amount)) > 0.01) reasons.push('Pricing snapshot total differs from saved quotation or is missing');
  const items = parse(row.line_items_json, 'Pricing lines');
  if (Array.isArray(items) && items.some(item => String(item?.hsn_code || '').replace(/\s/g, '') === '8443')) reasons.push('Legacy 8443 classification needs review');
  if (Number(row.panel_count) > 0 && Number(row.panel_wattage_wp) > 0 && Number(row.system_capacity_kw) > 0 && Math.abs(row.panel_count * row.panel_wattage_wp / 1000 - row.system_capacity_kw) > 0.0005) {
    if (!row.equipment_confirmation_json) reasons.push('Capacity/panel total mismatch lacks confirmation');
  }
  return [...new Set(reasons)];
}
async function history(db, id) {
  const [rows] = await db.query('SELECT h.*,u.full_name AS captured_by_name FROM quotation_bom_history h LEFT JOIN users u ON u.id=h.captured_by WHERE h.quotation_id=? ORDER BY h.revision_number DESC', [id]);
  return rows.map(row => ({ ...row, snapshot: JSON.parse(row.snapshot_json), changes: JSON.parse(row.changes_json), snapshot_json: undefined, changes_json: undefined }));
}
module.exports = { ensure, capture, issues, history };
