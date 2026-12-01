const columns = {
  bom_lines_json: 'LONGTEXT NULL',
  bom_confirmation_json: 'LONGTEXT NULL',
  pricing_scope_json: 'LONGTEXT NULL',
  equipment_confirmation_json: 'LONGTEXT NULL',
  panel_model: 'VARCHAR(255) NULL',
  panel_wattage_wp: 'DECIMAL(12,3) NULL',
  panel_dcr: 'TINYINT NULL',
  inverter_model: 'VARCHAR(255) NULL',
  inverter_phase: 'VARCHAR(20) NULL',
  structure_remarks: 'TEXT NULL',
  panel_brand: 'VARCHAR(255) NULL',
  panel_type: 'VARCHAR(255) NULL',
  panel_count: 'INT NULL',
  inverter_brand: 'VARCHAR(255) NULL',
  inverter_capacity_kw: 'DECIMAL(12,3) NULL',
  structure_type: 'VARCHAR(255) NULL',
};
const ready = new WeakMap();

async function ensure(db) {
  if (!ready.has(db)) ready.set(db, (async () => {
    await require('./quotationBomHistory').ensure(db);
    const [existing] = await db.query('SHOW COLUMNS FROM quotations');
    const names = new Set(existing.map(row => row.Field));
    for (const [name, type] of Object.entries(columns)) {
      if (names.has(name)) {
        const column = existing.find(row => row.Field === name);
        if (['panel_brand', 'panel_type', 'panel_count', 'inverter_brand', 'inverter_capacity_kw', 'structure_type'].includes(name) && (column.Null !== 'YES' || column.Default != null || column.Type.toLowerCase().replace(/int\(\d+\)/, 'int') !== type.replace(' NULL', '').toLowerCase())) {
          await db.query(`ALTER TABLE quotations MODIFY COLUMN ${name} ${type}`);
        }
        continue;
      }
      try { await db.query(`ALTER TABLE quotations ADD COLUMN ${name} ${type}`); }
      catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error; }
    }
  })().catch(error => { ready.delete(db); throw error; }));
  return ready.get(db);
}

function normalise(body, current = {}) {
  const result = {};
  const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };
  for (const field of ['panel_brand', 'panel_type', 'panel_model', 'inverter_brand', 'inverter_model', 'structure_type', 'structure_remarks']) {
    const value = body[field] === undefined ? current[field] : body[field];
    if (value != null && typeof value !== 'string') fail(`Invalid ${field}.`);
    const text = String(value ?? '').trim();
    if (text.length > (field === 'structure_remarks' ? 4000 : 255)) fail(`${field} is too long.`);
    result[field] = text || null;
  }
  for (const field of ['system_capacity_kw', 'panel_count', 'panel_wattage_wp', 'inverter_capacity_kw']) {
    const value = body[field] === undefined ? current[field] : body[field];
    const number = value === '' || value == null ? null : Number(value);
    if (number !== null && (!Number.isFinite(number) || number <= 0 || number > 100000000 || (field === 'panel_count' && !Number.isInteger(number)))) fail(`Enter a positive ${field === 'panel_count' ? 'whole number for panel count' : field}.`);
    if (field === 'system_capacity_kw' && number === null) fail('System capacity is required.');
    if (number !== null && field !== 'panel_count') {
      const precision = field === 'system_capacity_kw' ? 100 : 1000;
      if (Math.abs(number * precision - Math.round(number * precision)) > 0.00001 || (field === 'system_capacity_kw' && number > 9999.99)) fail(`Use ${precision === 100 ? 'two' : 'three'} decimal places for ${field}${field === 'system_capacity_kw' ? ' (maximum 9999.99)' : ''}.`);
    }
    result[field] = number;
  }
  const dcr = body.panel_dcr === undefined ? current.panel_dcr : body.panel_dcr;
  if (![undefined, null, '', true, false, 0, 1, '0', '1'].includes(dcr)) fail('Choose Yes or No for panel DCR.');
  result.panel_dcr = dcr === '' || dcr == null ? null : Number(dcr);
  const phase = body.inverter_phase === undefined ? current.inverter_phase : body.inverter_phase;
  if (phase && !['single', 'three'].includes(phase)) fail('Choose single or three phase.');
  result.inverter_phase = phase || null;
  return result;
}

async function save(db, id, equipment) {
  const names = Object.keys(equipment);
  await db.query(`UPDATE quotations SET ${names.map(name => `${name}=?`).join(',')} WHERE id=?`, [...names.map(name => equipment[name]), id]);
}

function confirm(equipment, body, current = {}) {
  const issued = (body.status ?? current.status ?? 'Sent') !== 'Draft';
  const names = ['system_capacity_kw', 'panel_wattage_wp', 'panel_count', 'inverter_capacity_kw'];
  const snapshot = Object.fromEntries(names.map(name => [name, equipment[name]]));
  snapshot.inverter_phase = equipment.inverter_phase;
  const submitted = body.equipment_confirmation;
  if (issued && (names.some(name => !equipment[name]) || !submitted || names.some(name => Number(submitted[name]) !== equipment[name]) || (submitted.inverter_phase || null) !== equipment.inverter_phase)) {
    throw Object.assign(new Error('Enter panel wattage, whole panel count and actual inverter capacity, then confirm the equipment summary before issuing.'), { status: 400 });
  }
  return { ...equipment, equipment_confirmation_json: submitted && names.every(name => Number(submitted[name]) === equipment[name]) && (submitted.inverter_phase || null) === equipment.inverter_phase ? JSON.stringify(snapshot) : null };
}

module.exports = { ensure, normalise, save, confirm };
