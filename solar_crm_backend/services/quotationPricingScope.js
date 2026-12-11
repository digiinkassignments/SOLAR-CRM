async function snapshot(db, equipment, pricing, source) {
  const lines = JSON.parse(equipment.bom_lines_json || '[]');
  const capacity = Number(equipment.system_capacity_kw);
  return JSON.stringify({
    pricing_model: 'turnkey',
    equipment: { system_capacity_kw: capacity, panel_total_kwp: equipment.panel_count && equipment.panel_wattage_wp ? Number((equipment.panel_count * equipment.panel_wattage_wp / 1000).toFixed(3)) : null, inverter_capacity_kw: equipment.inverter_capacity_kw },
    price: { name: `${capacity} kW ${source.system_type || 'Solar'} turnkey solar system`, unit: 'System', quantity: 1,
      base_amount: pricing.persistedBasePrice + pricing.persistedStructureCost,
      discount_amount: pricing.persistedDiscount, gst_amount: pricing.gstAmount, total_amount: pricing.totalAmount,
      hsn_code: '' },
    bom: lines,
    solar_estimate: (() => { try { return JSON.parse(source.pricing_scope_json || '{}').solar_estimate || null; } catch { return null; } })(),
  });
}
module.exports = { snapshot };
