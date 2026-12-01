const read = (value, fallback) => {
  if (value == null || value === '') return fallback;
  try { return typeof value === 'string' ? JSON.parse(value) : value; }
  catch { throw new Error('Saved quotation scope is invalid. Reopen the quotation before generating its PDF.'); }
};
const entered = value => value !== '' && value != null;
const number = value => Number(value).toLocaleString('en-IN', { maximumFractionDigits: 3 });

// Never generate equipment, makes or quantities from pricing lines or defaults.
export function savedQuotationScope(quotation) {
  const scope = read(quotation.pricing_scope_json, null);
  const rows = read(quotation.bom_lines_json, scope?.bom || []);
  if (!Array.isArray(rows)) throw new Error('Saved equipment schedule is invalid.');
  const equipment = rows.filter(row => row.include_in_pdf === true).map(row => {
    let specification = String(row.specification || '').trim();
    if (row.kind === 'panels') {
      if (row.unit !== 'Nos' || Number(row.quantity) !== Number(quotation.panel_count) || !(Number(quotation.panel_wattage_wp) > 0)) throw new Error('Saved panel schedule does not match panel count and wattage. Review the BOM first.');
      const extra = specification.split('\n').filter(text => !/^\s*(?:\d+(?:\.\d+)?\s*Wp|Total\s+\d+(?:\.\d+)?\s*kWp|DCR:\s*(?:Yes|No))\s*$/i.test(text));
      specification = [...new Set([...extra, `${number(quotation.panel_wattage_wp)} Wp per panel`, `Total ${number(Number(quotation.panel_count) * Number(quotation.panel_wattage_wp) / 1000)} kWp`])].filter(Boolean).join('\n');
    }
    if (row.kind === 'inverter') {
      if (!(Number(quotation.inverter_capacity_kw) > 0)) throw new Error('Actual inverter capacity is missing from the saved quotation.');
      const extra = specification.split('\n').filter(text => !/^\s*(?:\d+(?:\.\d+)?\s*kW|Inverter capacity:\s*\d+(?:\.\d+)?\s*kW)\s*$/i.test(text));
      specification = [...new Set([...extra, `Inverter capacity: ${number(quotation.inverter_capacity_kw)} kW`])].filter(Boolean).join('\n');
    }
    if (row.kind === 'structure' && entered(row.quantity) && (!['Set', 'LS'].includes(row.unit) || Number(row.quantity) !== 1)) throw new Error('Structure must use 1 Set or 1 LS. Review the saved BOM.');
    return { ...row, specification, unit: row.unit || '-', quantity: entered(row.quantity) ? number(row.quantity) : '-', make: row.make || '-' };
  });
  return { equipment, price: scope?.pricing_model === 'turnkey' ? scope.price : null };
}
