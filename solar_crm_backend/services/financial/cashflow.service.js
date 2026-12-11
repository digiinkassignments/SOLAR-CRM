/**
 * Multi-Year Cash Flow & Lifecycle Financial Schedule Engine
 */

const calculateCashFlowSchedule = ({
  netCost = 0,
  initialAnnualGenerationKwh = 0,
  initialTariffRate = 8.0,
  years = 25,
  initialAnnualSavings = null,
  annualBill = Infinity,
  annualMaintenance = null,
  freeMaintenanceYears = 5,
  annualDegradationPercent = 0.5,
  tariffEscalationPercent = 4.0,
}) => {
  const schedule = [];
  let cumulativeSavings = 0;
  let remainingInvestment = netCost;
  let breakevenYear = null;

  let currentGen = initialAnnualGenerationKwh;
  let currentTariff = initialTariffRate;

  for (let year = 1; year <= years; year++) {
    if (year > 1) {
      currentGen *= (1 - annualDegradationPercent / 100);
      currentTariff *= (1 + tariffEscalationPercent / 100);
    }

    const generationValue = year === 1 && initialAnnualSavings !== null ? initialAnnualSavings : currentGen * currentTariff;
    const maintenanceCost = year > freeMaintenanceYears && annualMaintenance !== null ? annualMaintenance : 0;
    const billSaving = Number(Math.min(generationValue, annualBill * Math.pow(1 + tariffEscalationPercent / 100, year - 1)).toFixed(2));
    const yearSavings = Number((billSaving - maintenanceCost).toFixed(2));
    cumulativeSavings = Number((cumulativeSavings + yearSavings).toFixed(2));
    remainingInvestment -= yearSavings;

    if (remainingInvestment <= 0 && breakevenYear === null) {
      breakevenYear = year;
    }

    schedule.push({
      year,
      generation_kwh: Math.round(currentGen),
      tariff_rate: parseFloat(currentTariff.toFixed(2)),
      annual_bill_saving: billSaving,
      maintenance_cost: maintenanceCost,
      annual_savings: yearSavings,
      cumulative_savings: cumulativeSavings,
      net_cash_flow: yearSavings - (year === 1 ? netCost : 0),
    });
  }

  const twentyFiveYearSavings = Number((cumulativeSavings - netCost).toFixed(2));

  return {
    lifespan_years: years,
    total_cumulative_savings: cumulativeSavings,
    twenty_five_year_savings: twentyFiveYearSavings,
    breakeven_year: breakevenYear,
    cashflow_schedule: schedule,
  };
};

module.exports = {
  calculateCashFlowSchedule,
};
