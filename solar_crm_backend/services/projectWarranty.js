const date=require('./subsidyRules').dateOnly;
function add(value,years=0,days=0){if(!date(value))return null;const d=new Date(date(value)+'T12:00:00Z');d.setUTCFullYear(d.getUTCFullYear()+Number(years));d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
function fromHandover(h){if(!h)return {};const start=date(h.warranty_start_date)||date(h.handover_date);return {
 warranty_start_date:start,free_service_end_date:date(h.amc_warranty_end)||add(start,h.amc_warranty_years??1),
 panel_warranty_years:h.module_warranty_years??25,panel_product_warranty_years:h.module_warranty_years??25,panel_product_warranty_end:date(h.module_warranty_end)||add(start,h.module_warranty_years??25),
 panel_performance_warranty_years:h.module_warranty_years??25,panel_performance_warranty_end:date(h.module_warranty_end)||add(start,h.module_warranty_years??25),
 inverter_warranty_years:h.inverter_warranty_years??5,inverter_warranty_end:date(h.inverter_warranty_end)||add(start,h.inverter_warranty_years??5),installation_warranty_years:h.workmanship_warranty_years??5,installation_warranty_end:date(h.workmanship_warranty_end)||add(start,h.workmanship_warranty_years??5)};}
module.exports={add,fromHandover};
