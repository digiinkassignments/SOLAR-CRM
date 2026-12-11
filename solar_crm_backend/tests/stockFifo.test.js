const test=require('node:test'),assert=require('node:assert/strict');
const {replay}=require('../services/stockFifo');
const baseline={opening_stock:0,opening_reserved:0};
const row=(id,type,quantity,rate,date=`2026-12-${String(id).padStart(2,'0')} 10:00:00`)=>({id,item_id:1,transaction_number:'TXN-'+id,transaction_type:type,quantity,unit_price:rate,created_at:date});
const example=[row(1,'IN',100,8),row(2,'IN',50,10),row(3,'OUT',120,null)];
test('FIFO splits 120 units across 100 at 8 and 20 at 10; value left is 300',()=>{
 const r=replay(example,baseline,null,1);assert.equal(r.transactions[2].total_value,1000);assert.equal(r.transactions[2].unit_price,8.33);assert.equal(r.current_stock,30);assert.equal(r.stock_value,300);assert.deepEqual(r.allocations.map(l=>[l.quantity,l.total_value]),[[100,800],[20,200]]);assert.equal(r.last_purchase_rate,10);
});
test('Manual selection issues only from the chosen lot',()=>{
 const r=replay([...example.slice(0,2),{...row(3,'OUT',40,null),issue_lot_key:'txn:2'}],baseline,null,1);
 assert.equal(r.stock_value,900);assert.equal(r.transactions[2].total_value,400);assert.equal(r.lots[0].remaining_quantity,100);
 assert.throws(()=>replay([...example.slice(0,2),{...row(3,'OUT',51,null),issue_lot_key:'txn:2'}],baseline,null,1),/selected lot/);
});
test('Opening stock is the oldest lot and missing rate is zero cost, not a guessed rate',()=>{
 const r=replay([row(1,'IN',100,6500),row(2,'OUT',90,null)],{opening_stock:80,opening_reserved:0},null,1);
 assert.equal(r.transactions[1].total_value,65000);assert.equal(r.lots[0].unit_price,null);assert.equal(r.stock_value,585000);
 const repriced=replay([row(1,'IN',100,6500),row(2,'OUT',90,null)],{opening_stock:80,opening_reserved:0},650,1);
 assert.equal(repriced.transactions[1].total_value,117000);
});
test('Rate edits revalue every dependent issue and preserve source selections',()=>{
 const r=replay([{...example[0],unit_price:9},example[1],example[2]],baseline,null,1);
 assert.equal(r.transactions[2].total_value,1100);assert.equal(r.stock_value,300);
});
test('Changed IN dates change FIFO order; pinned OUT choices survive replay',()=>{
 const rows=[example[1],example[0],example[2]],r=replay(rows,baseline,null,1);
 assert.equal(r.transactions[2].total_value,1060);assert.equal(r.stock_value,240);
 assert.throws(()=>replay([example[2],example[0],example[1]],baseline,null,1),/insufficient stock/);
});
test('Adjustment additions form lots, reductions consume FIFO; reservations do not consume lots',()=>{
 const rows=[row(1,'IN',10,8),{...row(2,'ADJUSTMENT',5,10),quantity_before:10,quantity_after:15},row(3,'RESERVED',2,null),{...row(4,'ADJUSTMENT',3,null),quantity_before:15,quantity_after:12},row(5,'RELEASED',2,null)];
 const r=replay(rows,baseline,null,1);assert.equal(r.stock_value,106);assert.equal(r.current_stock,12);assert.equal(r.reserved_stock,0);
});
test('An issue cannot consume a future, foreign or removed lot',()=>{
 assert.throws(()=>replay([{...row(1,'OUT',1,null),issue_lot_key:'txn:2'},row(2,'IN',10,8)],baseline,null,1),/selected lot/);
 assert.throws(()=>replay([{...example[0]}, {...row(2,'OUT',1,null),issue_lot_key:'opening:99'}],baseline,null,1),/selected lot/);
});
test('Zero quantity cancellations conserve inventory and paise valuation is exact',()=>{
 const r=replay([row(1,'IN',3,.1),row(2,'IN',7,.3),row(3,'OUT',4,null),row(4,'OUT',0,null)],baseline,null,1);
 assert.equal(r.transactions[2].total_value,.6);assert.equal(r.stock_value,1.8);assert.equal(r.current_stock,6);
});
test('Conservation holds across deterministic quantity/rate combinations',()=>{
 for(let a=1;a<35;a++)for(let b=1;b<9;b++){
  const q=Math.min(a+b,a+2),r=replay([row(1,'IN',a,8.12),row(2,'IN',b,10.37),row(3,'OUT',q,null)],baseline,null,1);
  assert.equal(r.current_stock,a+b-q);assert.equal(Math.round((r.stock_value+r.transactions[2].total_value)*100),a*812+b*1037);
 }
});

test('Migration opening rate uses last recorded receipt, never overwrites a manual opening rate',()=>{
 const {openingRateFor}=require('../services/stockFifo');
 assert.equal(openingRateFor({unit_price:4},{opening_price:3},example),10);
 assert.equal(openingRateFor({unit_price:0},{opening_price:0},[]),null);
 assert.equal(openingRateFor({unit_price:4},{opening_price:3},[]),4);
});
