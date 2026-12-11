/**
 * Solar Electricity Savings & Net-Metering Engine
 */

const calculateSolarSavings = ({
  monthlyGenerationKwh = 0,
  annualGenerationKwh = 0,
  tariffRate = 8.0,
  monthlyBill = Infinity,
}) => {
  const rate = Math.max(0.1, parseFloat(tariffRate) || 8.0);
  const monthlySavings = Number(Math.min(monthlyGenerationKwh * rate, Math.max(0, monthlyBill)).toFixed(2));
  const annualSavings = Number((monthlySavings * 12).toFixed(2));
  const thirtyYearSavings = Math.round(annualSavings * 30.0); // Matches ₹12.75 L benchmark

  return {
    tariff_rate: rate,
    monthly_savings: monthlySavings,
    annual_savings: annualSavings,
    thirty_year_savings: thirtyYearSavings,
  };
};

module.exports = {
  calculateSolarSavings,
};
