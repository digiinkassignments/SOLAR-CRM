const test = require("node:test");
const assert = require("node:assert/strict");

const { calculateSolarSystem } = require("../services/solarCalculatorService");
const { calculateGovtSubsidy } = require("../services/financial/subsidy.service");
const { calculatePanelHardware } = require("../services/solar/panelSizing.service");
const { calculateInverterHardware } = require("../services/solar/inverterSizing.service");
const { calculateRoofArea } = require("../services/solar/roofSizing.service");
const { calculateCashFlowSchedule } = require("../services/financial/cashflow.service");

test("Bill mode uses whole-panel installed capacity for generation, costs and bill-capped savings", () => {
  const r = calculateSolarSystem({monthly_bill:7500, tariff_rate:8,state:'Rajasthan',state_values:{units_per_kw_year:1650,tariff:8,source:'Synthetic cap test'}});
  assert.equal(r.recommended_kw,6.79);
  assert.equal(r.panel_count,13);
  assert.equal(r.actual_dc_kw,7.15);
  assert.equal(r.annual_generation_kwh,11798);
  assert.equal(r.gross_cost,403439);
  assert.equal(r.monthly_savings,7500);
  assert.equal(r.annual_savings,90000);
  assert.equal(r.structured.cashflow_schedule[0].annual_savings,90000);
  assert.equal(r.is_feasible,true);
  assert.equal(r.roof_limited,false);
});

test("2. Units Mode Calculation - 494 units input", () => {
  const result = calculateSolarSystem({
    calc_mode: "units",
    monthly_units: 494,
    tariff_rate: 8.0,
    property_type: "Residential",
    subsidy_type: "With Subsidy (DCR)",
    state: "Default",
  });

  assert.equal(result.recommended_kw, 3.58);
  assert.equal(result.monthly_units, 494);
  assert.equal(result.panel_count, 7);
  assert.equal(result.subsidy_amount, 78000);
});

test("3. Roof Area Mode Calculation - 500 sq.ft roof at 100% usability", () => {
  const result = calculateSolarSystem({
    calc_mode: "roof",
    roof_area_sqft: 500,
    roof_usable_percent: 100,
    tariff_rate: 8.0,
  });

  assert.equal(result.recommended_kw, 7.14);
  assert.equal(result.panel_count, 12);
  assert.equal(result.actual_dc_kw, 6.6);
  assert.ok(result.required_area_sqft <= 500);
  assert.equal(result.subsidy_amount, 78000); // capped at ₹78,000 for residential
});

test("4. Government Subsidy Rules - PM Surya Ghar Slabs & Caps", () => {
  // 1.5 kW => ₹45,000
  const sub1 = calculateGovtSubsidy({ recommendedKw: 1.5, propertyType: "Residential", subsidyType: "With Subsidy (DCR)" });
  assert.equal(sub1.subsidy_amount, 45000);

  // 2.5 kW => ₹60,000 + (0.5 * 18,000) = ₹69,000
  const sub2 = calculateGovtSubsidy({ recommendedKw: 2.5, propertyType: "Residential", subsidyType: "With Subsidy (DCR)" });
  assert.equal(sub2.subsidy_amount, 69000);

  // 5.0 kW => Capped at max ₹78,000
  const sub3 = calculateGovtSubsidy({ recommendedKw: 5.0, propertyType: "Residential", subsidyType: "With Subsidy (DCR)" });
  assert.equal(sub3.subsidy_amount, 78000);

  // Non-DCR Panels => Ineligible (₹0)
  const sub4 = calculateGovtSubsidy({ recommendedKw: 3.0, propertyType: "Residential", subsidyType: "No Subsidy (Non-DCR)" });
  assert.equal(sub4.subsidy_amount, 0);

  // Commercial Property => Ineligible (₹0)
  const sub5 = calculateGovtSubsidy({ recommendedKw: 10.0, propertyType: "Commercial", subsidyType: "With Subsidy (DCR)" });
  assert.equal(sub5.subsidy_amount, 0);
});

test("5. Panel & Inverter Hardware Sizing", () => {
  const panel = calculatePanelHardware({ recommendedKw: 5.5, panelWattageOverride: 550 });
  assert.equal(panel.panel_count, 10);
  assert.equal(panel.actual_dc_kw, 5.5);

  const inverterSmall = calculateInverterHardware({ recommendedKw: 3.0, actualDcKw: 3.3, connectionPhase: "Single Phase" });
  assert.equal(inverterSmall.inverter_kw, 3.0);
  assert.equal(inverterSmall.connection_phase, "Single Phase");

  const inverterLarge = calculateInverterHardware({ recommendedKw: 10.0, actualDcKw: 11.0, connectionPhase: "Single Phase" });
  assert.equal(inverterLarge.inverter_kw, 10.0);
  assert.equal(inverterLarge.connection_phase, "3 Phase"); // auto upgrades to 3 Phase for > 8kW
});

test("6. Roof Sizing & Feasibility Check", () => {
  // Adequate roof space
  const roofGood = calculateRoofArea({ recommendedKw: 3.0, roofAreaSqft: 400, roofUsablePercent: 100 });
  assert.equal(roofGood.usable_roof_area_sqft, 400);
  assert.equal(roofGood.required_area_sqft, 210);
  assert.equal(roofGood.is_feasible, true);

  // Small / Insufficient roof space
  const roofSmall = calculateRoofArea({ recommendedKw: 5.0, roofAreaSqft: 200, roofUsablePercent: 50 });
  assert.equal(roofSmall.usable_roof_area_sqft, 100);
  assert.equal(roofSmall.required_area_sqft, 350);
  assert.equal(roofSmall.is_feasible, false);
});

test("7. Multi-Year Cashflow & Financial Schedule", () => {
  const cf = calculateCashFlowSchedule({
    netCost: 124000,
    initialAnnualGenerationKwh: 5314,
    initialTariffRate: 8.0,
    years: 25,
  });

  assert.equal(cf.lifespan_years, 25);
  assert.equal(cf.cashflow_schedule.length, 25);
  assert.ok(cf.twenty_five_year_savings > 0);
  assert.ok(cf.breakeven_year <= 5);
});

test('Savings and installed sizing remain consistent across modes, roofs and states',()=>{
  for(const mode of ['bill','units','roof']) for(const roof of [0,1,200,500,2000]) for(const state of ['Rajasthan','Gujarat','Kerala']) {
    const r=calculateSolarSystem({calc_mode:mode,monthly_bill:7500,monthly_units:937.5,tariff_rate:8,roof_area_sqft:roof,state});
    assert.ok(r.monthly_savings<=r.monthly_bill);
    assert.equal(r.annual_savings,r.monthly_savings*12);
    assert.equal(r.actual_dc_kw,r.panel_count*550/1000);
    assert.equal(r.structured.cashflow_schedule[0].annual_savings,r.annual_savings);
    assert.ok(Number.isFinite(r.structured.system.inverter_ac_kw));
    if(roof) assert.ok(r.required_area_sqft<=roof);
    assert.equal(r.twenty_five_year_savings,Number((r.structured.cashflow_schedule.at(-1).cumulative_savings-r.net_cost).toFixed(2)));
  }
});
test('State resolution uses category tariff, fallback and declared source',()=>{
 const values=require('../services/solar/stateValues');
 assert.equal(values.seed.length,37);
 assert.equal(values.resolve(values.seed,'Rajasthan','Commercial').tariff,10.8);
 assert.equal(values.resolve(values.seed,'Kerala').national_default_used,true);
 assert.equal(values.resolve(values.seed,'Rajasthan').national_default_used,true);
 const rows=values.seed.map(r=>r.state==='Rajasthan'?{...r,units_per_kw_year:1560,source:'Approved engineering table'}:r);
 const r=calculateSolarSystem({monthly_bill:7500,tariff_rate:8,state_values:values.resolve(rows,'Rajasthan')});
 assert.equal(r.annual_generation_kwh,11154);
 assert.equal(r.state_values.source,'Approved engineering table');
});
test('CO2 uses CEA v22 factor and the same degraded 25-year generation',()=>{
 const r=calculateSolarSystem({monthly_bill:7500});
 const total=r.structured.cashflow_schedule.reduce((s,y)=>s+y.generation_kwh,0);
 assert.equal(r.grid_emission_factor_kg_per_kwh,0.675);
 assert.equal(r.co2_offset_tonnes,Math.round(total*0.675/1000));
 assert.equal(r.trees_planted,Math.round(total*0.675/60));
});

test('Decimal bills remain capped and year one agrees to the paise',()=>{
 const r=calculateSolarSystem({monthly_bill:7500.12,tariff_rate:8,state_values:{units_per_kw_year:1650,tariff:8}});
 assert.equal(r.monthly_savings,7500.12);
 assert.equal(r.monthly_bill,7500.12);
 assert.equal(r.annual_savings,90001.44);
 assert.equal(r.structured.cashflow_schedule[0].annual_savings,90001.44);
});

test('Approved assumptions default to 4%, 0.5%, five free years and no invented AMC',()=>{
 const r=calculateSolarSystem({monthly_bill:7500});
 assert.equal(r.assumptions.tariff_escalation_percent,4);
 assert.equal(r.assumptions.annual_degradation_percent,0.5);
 assert.equal(r.assumptions.free_maintenance_years,5);
 assert.equal(r.assumptions.annual_maintenance,null);
 assert.equal(r.maintenance_note,'Maintenance cost not included');
 assert(r.structured.cashflow_schedule.every(y=>y.maintenance_cost===0));
 const y2=r.structured.cashflow_schedule[1];
 assert.equal(y2.generation_kwh,Math.round(r.annual_generation_kwh*0.995));
 assert.equal(y2.tariff_rate,8.32);
});
test('AMC starts after the editable free period, explicit zero is included, and costs reduce cumulative benefit',()=>{
 const inputs={monthly_bill:7500};
 const base=calculateSolarSystem(inputs);
 const paid=calculateSolarSystem({...inputs,cashflow_settings:{...base.assumptions,annual_maintenance:3500}});
 assert(paid.structured.cashflow_schedule.slice(0,5).every(y=>y.maintenance_cost===0));
 assert(paid.structured.cashflow_schedule.slice(5).every(y=>y.maintenance_cost===3500));
 assert.equal(base.twenty_five_year_savings-paid.twenty_five_year_savings,20*3500);
 const immediate=calculateSolarSystem({...inputs,cashflow_settings:{...base.assumptions,annual_maintenance:3500,free_maintenance_years:0}});
 assert.equal(immediate.structured.cashflow_schedule[0].annual_savings,immediate.annual_savings-3500);
 const zero=calculateSolarSystem({...inputs,cashflow_settings:{...base.assumptions,annual_maintenance:0}});
 assert.equal(zero.maintenance_included,true);
 assert.notEqual(zero.maintenance_note,'Maintenance cost not included');
});
