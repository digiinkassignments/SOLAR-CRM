const test = require('node:test');
const assert = require('node:assert/strict');
const policy = require('../services/quotationGstPolicy');
const db = rule => ({ query: async () => [[rule]] });
const rule = { customer_type: 'Residential', gst_applicable: 0, enabled: 1, version: 2 };

test('Residential quotation ignores legacy rule flags and allows every role to choose GST', async () => {
  const noRules={query(){assert.fail('Residential quotation must not read CA/activation settings');}};
  for(const role_id of [1,2,3]) {
    const user={id:role_id,role_id};
    assert.equal((await policy.resolve(noRules,{customer_type:'Residential'},null,user)).gst_applicable,false);
    for(const enabled of [true,false]) {
      const result=await policy.resolve(noRules,{customer_type:'Residential',gst_applicable:enabled},null,user);
      assert.equal(result.gst_applicable,enabled);assert.equal(result.gst_exception,false);
      const totals=policy.calculate({base_price:100000},null,result);
      assert.equal(totals.totalAmount,enabled?108900:100000);
    }
  }
});
test('Commercial rule and invoice approval restrictions stay unchanged', async () => {
 const user={id:3,role_id:3};
 const commercial={...rule,customer_type:'Commercial',gst_applicable:1};
 assert.equal((await policy.resolve(db(commercial),{customer_type:'Commercial'},null,user)).gst_applicable,true);
 await assert.rejects(policy.resolve(db(commercial),{customer_type:'Commercial',gst_applicable:false},null,user),e=>e.status===403);
 await assert.rejects(policy.resolve(db({...rule,enabled:0}),{customer_type:'Residential'},null,user,{invoice:true}),e=>e.status===409);
});
test('BOM requires valid rows but no review confirmation or included-row minimum',()=>{
 const bom=require('../services/quotationBom');
 const row={kind:'other',equipment:'Cable scope',specification:'Included',unit:'',quantity:null,make:'',include_in_pdf:true,standard_inclusion:true};
 assert.equal(bom.prepare({status:'Sent',bom_lines:[row]},null,{}).bom_confirmation_json,null);
 assert.deepEqual(JSON.parse(bom.prepare({status:'Sent',bom_lines:[]},null,{}).bom_lines_json),[]);
 assert.throws(()=>bom.prepare({status:'Sent',bom_lines:[{...row,quantity:-1}]},null,{}),/positive quantity/);
});

test('Server calculation uses composite or item tax and subsidy is information only', () => {
  const commercial = { gst_applicable: true };
  const composite = policy.calculate({ base_price: 100000, subsidy_amount: 78000, gst_mode: 'solar_composite' }, null, commercial);
  assert.equal(composite.gstAmount, 8900);
  assert.equal(composite.netPayableAmount, 108900);
  const current = { base_price: 1000, line_items_json: JSON.stringify([{ name: 'A', quantity: 1, unit_price: 400, gst_rate: 5 }, { name: 'B', quantity: 1, unit_price: 600, gst_rate: 18 }]) };
  const itemised = policy.calculate({ gst_mode: 'itemised', discount_amount: 100 }, current, commercial);
  assert.equal(itemised.gstAmount, 115.2);
  assert.equal(itemised.tax.gst, itemised.gstAmount);
  const residential = policy.calculate({ gst_mode: 'itemised', discount_amount: 100 }, current, { gst_applicable: false });
  assert.equal(residential.totalAmount, 900);
  assert.equal(residential.effectiveGstRate, 0);
  assert.ok(residential.quotationItems.items.every(item => item.gst_amount === 0));
});

test('Issued quotations preserve treatment and cannot return to draft or change type', async () => {
  const current = { status: 'Sent', customer_type: 'Commercial', gst_applicable: 1 };
  const noDb = { query() { assert.fail('Issued treatment must not read a new rule'); } };
  const value = await policy.resolve(noDb, {}, current, { role_id: 3 });
  assert.equal(value.gst_applicable, true);
  for (const body of [{ customer_type: 'Residential' }, { status: 'Draft' }, { gst_applicable: false }]) {
    await assert.rejects(policy.resolve(noDb, body, current, { role_id: 1 }), error => error.status === 409);
  }
});
