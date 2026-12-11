const {chromium}=require('../.tmp/project-ui/node_modules/playwright');
const assert=require('node:assert/strict');
const {calculateSolarSystem}=require('../solar_crm_backend/services/solarCalculatorService');
const values=require('../solar_crm_backend/services/solar/stateValues');
(async()=>{
const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
try {
const page=await browser.newPage();const errors=[];let rows=structuredClone(values.seed).map(r=>({...r,revision:1}));let requests=[];let assumptions={...require('../solar_crm_backend/services/solar/cashflowSettings').defaults,revision:1};
page.on('pageerror',e=>errors.push(e.message));
await page.route('**/api/**',async route=>{
const req=route.request(),u=new URL(req.url());if(!u.pathname.startsWith('/api/'))return route.continue();
let data=[];
if(u.pathname==='/api/calculator/assumptions'){if(req.method()==='PUT')assumptions={...req.postDataJSON(),annual_maintenance:req.postDataJSON().annual_maintenance===''?null:Number(req.postDataJSON().annual_maintenance),revision:assumptions.revision+1};return route.fulfill({json:{success:true,data:assumptions}});}
if(u.pathname==='/api/settings')data={company_name:'QA Solar'};
if(u.pathname==='/api/calculator/state-values')data=rows;
else if(u.pathname.startsWith('/api/calculator/state-values/')){
const draft=req.postDataJSON();assert.equal(draft.units_per_kw_year,'1560');data={...draft,revision:2};rows=rows.map(r=>r.state===draft.state?data:r);
} else if(u.pathname==='/api/calculator/calculate'){
const body=req.postDataJSON();requests.push(body);data=calculateSolarSystem({...body,cashflow_settings:assumptions,state_values:values.resolve(rows,body.state,body.property_type)});
}
await route.fulfill({json:{success:true,data}});
});
await page.goto('http://127.0.0.1:4198/tests/fixtures/calculator-fix.html');

await page.getByRole('spinbutton',{name:'Monthly electricity bill',exact:true}).fill('7500');
await page.getByText('7.15 kWp installed | 13 Panels',{exact:false}).first().waitFor();
assert(!(await page.getByText('Constrained Roof Space',{exact:true}).count()));
await page.getByRole('button',{name:'Edit state values',exact:true}).click();
await page.getByLabel('Units per kW per year',{exact:true}).fill('1560');
await page.getByLabel('Source / approved reference',{exact:true}).fill('QA approved state dataset');
await page.getByRole('button',{name:'Save state values',exact:true}).click();
await page.getByRole('button',{name:'Close',exact:true}).click();
await page.getByText('Rajasthan: 1560 units per kW per year',{exact:false}).waitFor();
await page.getByRole('tab').nth(3).click();
await page.getByText('Maintenance cost not included',{exact:false}).first().waitFor();
await page.getByRole('button',{name:'Edit 25-year assumptions',exact:true}).click();
await page.getByLabel('Yearly tariff increase (%)',{exact:true}).waitFor();
assert.equal(await page.getByLabel('Yearly tariff increase (%)',{exact:true}).inputValue(),'4');
assert.equal(await page.getByLabel('Yearly panel degradation (%)',{exact:true}).inputValue(),'0.5');
assert.equal(await page.getByLabel('Free maintenance years',{exact:true}).inputValue(),'5');
assert.equal(await page.getByLabel('Yearly maintenance cost after free years (Rs.)',{exact:true}).inputValue(),'');
await page.getByLabel('Yearly maintenance cost after free years (Rs.)',{exact:true}).fill('3500');
await page.getByRole('button',{name:'Save assumptions',exact:true}).click();
await page.getByText('3,500/year maintenance after 5 free years',{exact:false}).first().waitFor();
for(const width of [390,1440]){
await page.setViewportSize({width,height:1000});
for(let tab=0;tab<4;tab++){
await page.getByRole('tab').nth(tab).click();await page.waitForTimeout(200);
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Overflow '+width+' tab '+tab);
}
await page.screenshot({path:`.tmp/calculator-fix/ui-${width}.png`,fullPage:true});
}
await page.setViewportSize({width:390,height:850});
await page.getByRole('button',{name:'Edit 25-year assumptions',exact:true}).click();
await page.getByRole('dialog').waitFor();
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false,'Mobile assumptions dialog overflow');
await page.screenshot({path:'.tmp/calculator-fix/assumptions-390.png',fullPage:true});
await page.getByRole('button',{name:'Cancel',exact:true}).click();
assert.equal(errors.length,0,errors.join('\n'));assert(requests.length>0);
console.log('PASS: installed capacity, roof badge, logged-in state edit, editable approved assumptions/AMC, shared yield, 390/1440 layouts and four tabs; no browser errors');
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
