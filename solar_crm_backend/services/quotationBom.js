const sourceKeys = ['system_capacity_kw', 'system_type', 'panel_brand', 'panel_type', 'panel_model', 'panel_wattage_wp', 'panel_count', 'panel_dcr', 'inverter_brand', 'inverter_model', 'inverter_capacity_kw', 'inverter_phase', 'structure_type', 'structure_remarks'];
const numeric = new Set(['system_capacity_kw', 'panel_wattage_wp', 'panel_count', 'panel_dcr', 'inverter_capacity_kw']);
function source(value) {
  return Object.fromEntries(sourceKeys.map(key => [key, numeric.has(key) ? (value[key] === '' || value[key] == null ? null : Number(value[key])) : String(value[key] ?? '').trim()]));
}
function rows(input, equipment) {
  const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };
  if (!Array.isArray(input) || input.length > 100) fail('BOM must contain at most 100 lines.');
  const result = input.map((row, index) => {
    if (!row || typeof row !== 'object') fail('Invalid BOM line.');
    const value = {};
    for (const name of ['kind', 'equipment', 'specification', 'unit', 'make', 'hsn_code']) {
      if (row[name] != null && typeof row[name] !== 'string') fail(`Invalid BOM ${name}.`);
      value[name] = String(row[name] ?? '').trim();
      if (value[name].length > (name === 'specification' ? 4000 : 255)) fail(`BOM line ${index + 1}: ${name} is too long.`);
    }
    value.quantity = row.quantity === '' || row.quantity == null ? null : Number(row.quantity);
    if (typeof row.include_in_pdf !== 'boolean' || typeof row.standard_inclusion !== 'boolean') fail('BOM inclusion flags must be true or false.');
    value.include_in_pdf = row.include_in_pdf;
    value.standard_inclusion = row.standard_inclusion;
    if (!['structure', 'panels', 'inverter', 'cables', 'boxes', 'earthing', 'meters', 'installation', 'other'].includes(value.kind)) fail('Invalid BOM equipment category.');
    if (value.unit && !['Nos', 'Set', 'Mtr', 'LS', 'kW'].includes(value.unit)) fail('Choose a valid BOM unit.');
    if (value.quantity !== null && (!Number.isFinite(value.quantity) || value.quantity <= 0 || value.quantity > 100000000 || Math.abs(value.quantity * 1000 - Math.round(value.quantity * 1000)) > 0.00001)) fail(`BOM line ${index + 1}: enter a positive quantity with up to three decimal places.`);
    if (['Nos', 'Set'].includes(value.unit) && value.quantity !== null && !Number.isInteger(value.quantity)) fail(`BOM line ${index + 1}: ${value.unit} needs a whole quantity.`);
    if (value.include_in_pdf) {
      if (!value.equipment) fail(`BOM line ${index + 1}: equipment is required.`);
      const noteOnly = value.standard_inclusion && !value.unit && value.quantity === null && !value.make;
      if (!noteOnly && (!value.unit || value.quantity === null)) fail(`BOM line ${index + 1}: enter unit and quantity, or keep the standard inclusion without quantity and make.`);
      if (value.kind === 'panels' && (value.unit !== 'Nos' || value.quantity !== equipment.panel_count)) fail('Panel BOM quantity must match the confirmed panel count, with unit Nos.');
      if (value.kind === 'structure' && !noteOnly && (!['Set', 'LS'].includes(value.unit) || value.quantity !== 1)) fail('Structure quantity must be 1 Set or 1 LS.');
      if (value.kind === 'cables' && !noteOnly && !['Mtr', 'LS'].includes(value.unit)) fail('Cables require Mtr or LS.');
    }
    return value;
  });
  if (result.filter(row => row.kind === 'panels' && row.include_in_pdf).length > 1) fail('Use one panel BOM line for the confirmed panel count.');
  return result;
}
function prepare(body, current, equipment) {
  let input = body.bom_lines;
  if (input === undefined) {
    try { input = JSON.parse(current?.bom_lines_json || '[]'); } catch { input = []; }
  }
  const lines = rows(input, equipment);
  const fingerprint = JSON.stringify([source({ ...current, ...body, ...equipment }), lines]);
  const confirmed = body.bom_confirmation === fingerprint;
  if ((body.status ?? current?.status ?? 'Sent') !== 'Draft' && (!confirmed || !lines.some(row => row.include_in_pdf))) {
    throw Object.assign(new Error('Review the BOM, include at least one line and confirm the final equipment list before generating.'), { status: 400 });
  }
  return { bom_lines_json: JSON.stringify(lines), bom_confirmation_json: confirmed ? fingerprint : null };
}
module.exports = { source, rows, prepare };
