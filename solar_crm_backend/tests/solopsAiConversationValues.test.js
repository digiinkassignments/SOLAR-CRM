'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {ground}=require('../services/solopsAi/conversationValues');
test('incoming inventory cannot invent purchase reference from an item lookup',()=>{
 const args=ground('stock_in_out',{item_id:1,transaction_type:'IN',quantity:3,reference_type:'PURCHASE'},'Item ID is 1, transaction type IN, actual received quantity 3.');
 assert.equal(args.reference_type,undefined);assert.equal(args.quantity,3);
});
test('explicit reference and previously validated reference survive subsequent turns',()=>{
 assert.equal(ground('stock_in_out',{},'Reference type PURCHASE, vendor QA Vendor, price 150.').reference_type,'PURCHASE');
 assert.equal(ground('stock_in_out',{reference_type:'DAMAGE'},'Quantity is 3.',{reference_type:'PURCHASE'}).reference_type,'PURCHASE');
});
test('loan preserves exact user bank name rather than model-shortened value',()=>{
 assert.equal(ground('loan_create',{bank_name:'Synthetic Bank'},'Customer ID 16, bank QA Synthetic Bank.').bank_name,'QA Synthetic Bank');
 assert.equal(ground('loan_create',{bank_name:'Synthetic Bank'},'Applied amount 100000.',{bank_name:'QA Synthetic Bank'}).bank_name,'QA Synthetic Bank');
});
test('explicit bank correction replaces previous value; ungrounded bank is missing',()=>{
 assert.equal(ground('loan_update',{bank_name:'Old'},'Bank name is "New Exact Bank".',{bank_name:'Old'}).bank_name,'New Exact Bank');
 assert.equal(ground('loan_create',{bank_name:'Invented'},'Customer ID 16.').bank_name,undefined);
});
test('bank initials and quoted punctuation are preserved',()=>{
 assert.equal(ground('loan_create',{bank_name:'Morgan'},'Bank J.P. Morgan.').bank_name,'J.P. Morgan');
 assert.equal(ground('loan_create',{},'Bank name: \"QA Bank Ltd.\".').bank_name,'QA Bank Ltd.');
});
test('unrelated tool values are untouched and input objects are immutable',()=>{
 const args={bank_name:'QA Exact'};assert.deepEqual(ground('customer_create',args,'Bank Other.'),args);ground('loan_create',args,'Bank Correct.');assert.equal(args.bank_name,'QA Exact');
});

test('loan cannot silently rewrite previously validated amount or stage',()=>{
 assert.throws(()=>ground('loan_create',{loan_amount_applied:10000},'Prepare the record.',{loan_amount_applied:100000}),e=>e.status===400);
 assert.equal(ground('loan_create',{loan_amount_applied:120000},'Change applied amount to 120000.',{loan_amount_applied:100000}).loan_amount_applied,120000);
 assert.throws(()=>ground('loan_create',{loan_stage:'Sanctioned'},'Prepare the record.',{loan_stage:'Applied'}),e=>e.status===400);
});
