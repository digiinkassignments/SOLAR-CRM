const { chromium } = require('../.tmp/project-ui/node_modules/playwright');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try {
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:1000}});
  const errors=[]; page.setDefaultTimeout(60000); page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{localStorage.setItem('token','test'); localStorage.setItem('user',JSON.stringify({id:1,role_id:1,role_name:'Admin',permissions:[],full_name:'UI Test',is_password_changed:1})); localStorage.setItem('solar_crm_tour_done','true');});
  await page.route('**/*',route=>{const url=new URL(route.request().url()); const path=url.pathname; if (!path.startsWith('/api')) return url.origin==='http://127.0.0.1:4175'?route.continue():route.abort(); return route.fulfill({json:{success:true,data:path.endsWith('/subscription/status')?{status:'Active',plan:{max_users:0}}:[],stats:{totalCustomers:0}}});});
  await page.goto('http://127.0.0.1:4175/customers');

  await page.getByRole('button',{name:'Add customer',exact:true}).first().click();
  const form=page.getByRole('dialog'); await form.waitFor();
  for (const [name,value] of [['Final amount','300000'],['Payment received','260000'],['Loan disbursed','50000']]) await form.getByLabel(name,{exact:true}).fill(value);
  assert.equal(await form.getByLabel('Final amount',{exact:true}).inputValue(),'3,00,000');
  assert.equal(await form.getByLabel('Final amount',{exact:true}).getAttribute('type'),'text');
  await form.getByText('Refund payable to buyer',{exact:true}).waitFor();
  await form.getByText('-\u20b910,000',{exact:true}).waitFor();
  await form.getByLabel('Refund paid',{exact:true}).fill('10000');
  await form.getByText('Settled',{exact:true}).waitFor();
  await form.getByLabel(/Refund date/).fill('2026-11-23');
  const bounds=await form.locator('[role="status"]').evaluate(el=>({h:el.offsetHeight,right:el.getBoundingClientRect().right})); assert(bounds.right<=width);
  if(width>600){
   const a=await form.getByLabel(/Refund date/).boundingBox(); const b=await form.getByLabel(/Refund mode/).boundingBox(); assert(Math.abs(a.y-b.y)<2);
  }
  await form.getByLabel('Loan disbursed',{exact:true}).fill('20000');
  await form.getByLabel('Refund paid',{exact:true}).fill('0');
  await form.getByText('Balance due',{exact:true}).waitFor();
  await form.getByText('\u20b920,000',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'.tmp/customer-money-'+width+'.png',fullPage:true});
  await page.close();
 }
 console.log('PASS: Indian inputs, no spinners, signed net balance states and desktop/mobile form layout.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
