const test=require('node:test'),assert=require('node:assert/strict');
const {match}=require('../services/customerCollections');
const row={created_at:'2026-12-03',status:'Active',project_stages:[],ledger:{invoices:[]}};
test('customer filters use creation dates and customer status',()=>{
 assert(match(row,{created_from:'2026-12-01',created_to:'2026-12-04',customer_status:'Active'},'2026-12-03'));
 assert(!match(row,{created_from:'2026-12-04'},'2026-12-03'));
 assert(!match(row,{created_to:'2026-12-02'},'2026-12-03'));
 assert(!match(row,{customer_status:'Inactive'},'2026-12-03'));
});

test('customer summary counts include the three solar types',()=>{const {totals}=require('../services/customerCollections');const ledger={balance_due:0,refund_due:0,contract_total:0,total_received:0,refunds_paid:0};const result=totals(['Residential','Residential','Commercial','Industrial'].map(solar_requirement=>({solar_requirement,ledger})));assert.equal(result.customers,4);assert.equal(result.residential_customers,2);assert.equal(result.commercial_customers,1);assert.equal(result.industrial_customers,1);});
