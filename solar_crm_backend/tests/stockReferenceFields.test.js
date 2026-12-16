const {test}=require('node:test'),assert=require('node:assert/strict');
const {referenceFields}=require('../services/stockCorrections');
const input={customer_id:42,reference_number:'PRJ-42',reference_id:42,vendor_name:'Supplier',vendor_invoice:'INV-1',notes:'Keep',quantity:3};
test('purchase keeps vendor fields and removes customer and project data',()=>{
 const row=referenceFields({...input,transaction_type:'IN',reference_type:'PURCHASE'});
 assert.equal(row.vendor_name,'Supplier');assert.equal(row.vendor_invoice,'INV-1');assert.equal(row.customer_id,null);assert.equal(row.reference_number,null);assert.equal(row.reference_id,null);assert.equal(row.quantity,3);
});
test('site dispatch, demos and customer returns accept customer IDs and clear vendor fields',()=>{
 for(const [transaction_type,reference_type] of [['OUT','PROJECT'],['OUT','LEAD'],['IN','RETURN']]){
 const row=referenceFields({...input,transaction_type,reference_type});assert.equal(row.customer_id,42);assert.equal(row.reference_number,'PRJ-42');assert.equal(row.vendor_name,null);assert.equal(row.vendor_invoice,null);
 }
});
test('non-customer movements discard stale hidden fields and retain stock values',()=>{
 for(const [transaction_type,reference_type] of [['OUT','RETURN'],['IN','ADJUSTMENT'],['OUT','ADJUSTMENT'],['OUT','DAMAGE'],['OUT','DAMAGED']]){
 const row=referenceFields({...input,transaction_type,reference_type});for(const k of ['customer_id','reference_number','reference_id','vendor_name','vendor_invoice'])assert.equal(row[k],null);assert.equal(row.quantity,3);assert.equal(row.notes,'Keep');
 }
});
