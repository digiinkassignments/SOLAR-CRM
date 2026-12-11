const {chromium}=require('../.tmp/project-ui/node_modules/playwright'),assert=require('node:assert/strict'),fifo=require('../solar_crm_backend/services/stockFifo');
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});try{
const page=await browser.newPage(),errors=[],posted=[],edits=[];page.on('pageerror',e=>errors.push(e.message));
let rows=[{id:1,item_id:1,transaction_type:'IN',quantity:100,unit_price:8,transaction_number:'LOT-OLD',created_at:'2026-12-01 10:00:00'},{id:2,item_id:1,transaction_type:'IN',quantity:50,unit_price:10,transaction_number:'LOT-NEW',created_at:'2026-12-02 10:00:00'}],openingRate=null;
const result=()=>fifo.replay(rows,{opening_stock:0,opening_reserved:0},null,1);
const item=()=>{const r=result();return {id:1,item_code:'QA-1',name:'FIFO Panel',category_id:1,category_name:'Solar Panels',unit:'Piece',current_stock:r.current_stock,reserved_stock:0,available_stock:r.current_stock,unit_price:10,last_purchase_rate:10,gst_rate:18,min_stock_level:5,reorder_level:10,stock_value:r.stock_value,lots:r.lots};};
const opening=()=>({id:2,item_code:'QA-2',name:'Opening Cable',category_id:1,unit:'Meter',current_stock:5,unit_price:0,last_purchase_rate:openingRate,stock_value:5*Number(openingRate||0),lots:[{lot_key:'opening:2',transaction_id:null,transaction_number:'Opening stock',received_at:'2026-12-01 10:00:00',remaining_quantity:5,original_quantity:5,unit_price:openingRate}]});
const txs=()=>result().transactions.map(t=>({...t,created_at_input:String(t.created_at).replace(' ','T'),item_name:'FIFO Panel',item_code:'QA-1',item_unit:'Piece',reference_type:'PROJECT',reference_number:'PRJ-QA',edit_version:0,created_by_name:'QA Admin',issue_lines:result().allocations.filter(l=>l.transaction_id===t.id)}));
await page.route('**/api/**',async route=>{const req=route.request(),u=new URL(req.url());if(!u.pathname.startsWith('/api/'))return route.continue();let data=[];
if(u.pathname==='/api/stock/categories')data=[{id:1,name:'Solar Panels',slug:'solar-panels'}];
else if(u.pathname==='/api/stock/items')data=[item(),opening()];
else if(u.pathname==='/api/stock/items/1/lots')data=result().lots;
else if(u.pathname==='/api/stock/items/2/opening-rate'){const body=req.postDataJSON();assert.equal(body.previous_rate,null);openingRate=Number(body.unit_price);data={unit_price:openingRate};}
else if(u.pathname==='/api/stock/report'){const cost=txs().filter(t=>t.transaction_type==='OUT').reduce((n,t)=>n+t.total_value,0);data={summary:{total_items:2,total_quantity:item().current_stock+5,total_valuation:item().stock_value+opening().stock_value,total_valuation_with_gst:(item().stock_value+opening().stock_value)*1.18},categories:[],project_costs:[{project_code:'PRJ-QA',issue_count:1,material_cost:cost}],unpriced_lots:openingRate==null?1:0};}
else if(u.pathname==='/api/stock/transactions'&&req.method()==='POST'){const body=req.postDataJSON();posted.push(body);rows.push({...body,id:3,transaction_number:'OUT-QA',created_at:'2026-12-03 10:00:00'});data=txs().at(-1);}
else if(u.pathname==='/api/stock/transactions')data=txs();
else if(u.pathname==='/api/stock/transactions/3'&&req.method()==='PUT'){const body=req.postDataJSON();edits.push(body);rows=rows.map(r=>r.id===3?{...r,...body}:r);data=txs().at(-1);}
else if(u.pathname.includes('/history'))data=[];
else if(u.pathname==='/api/stock/customers')data={rows:[],has_more:false};
await route.fulfill({json:{success:true,data,pagination:{total:Array.isArray(data)?data.length:0,page:1,limit:50}}});});
await page.goto('http://127.0.0.1:4198/tests/fixtures/stock-fifo.html');
await page.getByText('FIFO Panel',{exact:true}).waitFor();await page.getByText('Rate not recorded',{exact:false}).first().waitFor();
for(const width of [390,1440]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Stock list overflow '+width);await page.screenshot({path:`.tmp/stock-fifo/list-${width}.png`,fullPage:true});}
await page.getByRole('button',{name:'Stock out',exact:true}).first().click();await page.locator('input[name="quantity"]').fill('120');
await page.getByText('Estimated issue cost: Rs. 1,000',{exact:false}).waitFor();
await page.getByRole('combobox',{name:'Issue from',exact:true}).click();await page.getByRole('option',{name:/LOT-NEW/}).click();await page.locator('input[name="quantity"]').fill('20');await page.getByText('Estimated issue cost: Rs. 200',{exact:false}).waitFor();
await page.setViewportSize({width:390,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Stock OUT dialog overflow');await page.screenshot({path:'.tmp/stock-fifo/out-390.png',fullPage:true});
await page.getByRole('combobox',{name:'Issue from',exact:true}).click();await page.getByRole('option',{name:'Oldest first (FIFO)',exact:true}).click();await page.locator('input[name="quantity"]').fill('120');await page.getByRole('button',{name:'Confirm Stock OUT',exact:true}).click();
await page.getByRole('dialog').waitFor({state:'hidden'});assert.equal(posted[0].issue_lot_key,'');assert.equal(result().transactions.at(-1).total_value,1000);assert.equal(result().stock_value,300);
await page.getByRole('button',{name:'Edit opening rate',exact:true}).click();await page.getByLabel('Opening unit cost',{exact:true}).fill('2.5');await page.getByRole('button',{name:'Save rate',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});
await page.getByRole('button',{name:'Valuation Report',exact:true}).click();await page.getByText('Project material cost (issued stock)',{exact:true}).waitFor();await page.getByRole('cell',{name:'PRJ-QA',exact:true}).waitFor();await page.getByRole('button',{name:'Close',exact:true}).click();
await page.getByRole('button',{name:'QA transactions',exact:true}).click();await page.getByText('OUT-QA',{exact:true}).waitFor();
const outRow=page.getByRole('row').filter({has:page.getByText('OUT-QA',{exact:true})});await outRow.getByRole('button',{name:'Details',exact:true}).click();
await page.getByText('LOT-OLD: 100',{exact:false}).first().waitFor();await page.getByRole('button',{name:'Edit transaction',exact:true}).click();assert(await page.getByLabel('Unit cost (calculated from lots)',{exact:true}).isDisabled());assert.equal(await page.getByLabel('Edit reason (optional)',{exact:true}).count(),0);
await page.getByLabel('Quantity',{exact:true}).fill('20');await page.getByRole('combobox',{name:'Issue from',exact:true}).click();await page.getByRole('option',{name:/LOT-NEW/}).click();await page.getByRole('button',{name:'Save changes',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});assert.equal(edits[0].issue_lot_key,'txn:2');assert.equal(edits[0].created_at,'2026-12-03T10:00:00');assert.equal(result().transactions.at(-1).total_value,200);
assert.deepEqual(errors,[]);console.log('PASS FIFO cards, split preview, manual lot choice, opening rate edit, valuation/project report, issue details and edit; desktop/mobile layouts');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exit(1)});
