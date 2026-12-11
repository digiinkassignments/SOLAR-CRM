const stateValues = require('./stateValues');
const {
  calculateCashFlowSchedule
} = require('../financial/cashflow.service');
async function estimate(db, body, grossCost, subsidy) {
  const values = stateValues.resolve(await stateValues.list(db), body.state, body.customer_type || body.property_type || 'Residential');
  const assumptions = await require('./cashflowSettings').get(db);
  const capacity = Number(body.system_capacity_kw);
  const generation = Math.round(capacity * values.units_per_kw_year);
  const suppliedTariff = Number(body.tariff_rate);
  const tariff = Number.isFinite(suppliedTariff) && suppliedTariff > 0 && suppliedTariff <= 100 ? suppliedTariff : values.tariff;
  const bill = Number(body.monthly_bill);
  const billCap = Number.isFinite(bill) && bill > 0 ? bill : Infinity;
  const monthlySaving = Number(Math.min(Math.round(generation / 12) * tariff, billCap).toFixed(2));
  const annualSaving = Number((monthlySaving * 12).toFixed(2));
  const netCost = Math.max(0, grossCost - subsidy);
  const cashflow = calculateCashFlowSchedule({
    netCost,
    initialAnnualGenerationKwh: generation,
    initialTariffRate: tariff,
    initialAnnualSavings: annualSaving,
    annualBill: billCap * 12,
    tariffEscalationPercent: assumptions.tariff_escalation_percent,
    annualDegradationPercent: assumptions.annual_degradation_percent,
    annualMaintenance: assumptions.annual_maintenance,
    freeMaintenanceYears: assumptions.free_maintenance_years
  });
  return {
    annual_generation_kwh: generation,
    annual_savings: annualSaving,
    payback_years: annualSaving > 0 ? Number((netCost / annualSaving).toFixed(1)) : 0,
    twenty_five_year_savings: cashflow.twenty_five_year_savings,
    snapshot: {
      tariff_used: tariff,
      monthly_bill: Number.isFinite(billCap) ? billCap : null,
      state_values: values,
      installed_kw: capacity,
      ...assumptions,
      estimated_at: new Date().toISOString()
    }
  };
}
module.exports = {
  estimate
};
