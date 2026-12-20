const { chromium } = require('../.tmp/project-ui/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
(async () => {
 const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 let checks=0;fs.mkdirSync('.tmp/handover-completed',{recursive:true});
 try {
 for(const width of [390,768,1440]) {
  const page=await browser.newPage({viewport:{width,height:950}});let saved=null,invoiceLookups=0;
  let financials={contract_value:0,customer_payments:0,loan_disbursed:0,total_received:0,balance_due:0,project_received:0,loan_synced:0};
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{const r=route.request(),url=new URL(r.url());if(!url.pathname.startsWith('/api/'))return route.continue();let body={};
   if(url.pathname.endsWith('/handover')){if(r.method()!=='GET'){saved=r.postDataJSON();body={handover:saved,financials};}else body={handover:saved,financials};}
   else if(url.pathname.endsWith('/amc-plans'))body={plans:[]};else if(url.pathname.includes('/invoices')){invoiceLookups++;body={data:[{customer_name:'QA Customer',gross_total:999999}]};}
   return route.fulfill({json:body});
  });
  await page.goto('http://127.0.0.1:4208/tests/fixtures/project-stages.html');
  const open=async()=>{await page.getByRole('button',{name:'Update Handover',exact:true}).click();await page.getByRole('dialog').waitFor();return page.getByRole('dialog');};
  await page.getByRole('button',{name:'Handover',exact:true}).click();let dialog=await open();
  assert.equal(invoiceLookups,0);checks++;
  assert(await dialog.getByText('Still pending: plant training, app demo.',{exact:true}).isVisible());checks++;
  const name=dialog.getByRole('textbox',{name:'Handover Done By'});await name.fill('QA Custom Site Engineer');checks++;
  const training=dialog.getByRole('radiogroup',{name:'Plant Training Given'}),demo=dialog.getByRole('radiogroup',{name:'App Demo Given'});
  await training.getByRole('radio',{name:'Completed',exact:true}).check();assert(await dialog.getByText('Still pending: app demo.',{exact:true}).isVisible());checks++;
  await demo.getByRole('radio',{name:'Completed',exact:true}).check();assert(await dialog.getByText('Nothing pending',{exact:true}).isVisible());checks++;
  await dialog.getByRole('combobox',{name:'Handover Status'}).click();const completed=page.getByRole('option',{name:'Completed',exact:true});assert.equal(await completed.getAttribute('aria-disabled'),null);await completed.click();checks++;
  await page.screenshot({path:'.tmp/handover-completed/zero-contract-'+width+'.png'});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));checks++;
  await dialog.getByRole('button',{name:'Save Handover Details'}).click();await dialog.waitFor({state:'hidden'});
  assert.equal(saved.handover_manager,'QA Custom Site Engineer');assert.equal(saved.handover_status,'Completed');assert.equal(saved.customer_signature,0);checks++;
  financials={contract_value:10000,customer_payments:2000,loan_disbursed:3000,total_received:5000,balance_due:5000,project_received:5000,loan_synced:3000};
  await page.getByRole('button',{name:'Site',exact:true}).click();await page.getByRole('button',{name:'Handover',exact:true}).click();dialog=await open();
  assert(await dialog.getByText('Still pending: payment of Rs. 5,000.',{exact:true}).isVisible());checks++;
  await dialog.getByRole('radiogroup',{name:'Plant Training Given'}).getByRole('radio',{name:'Pending',exact:true}).check();await dialog.getByRole('radiogroup',{name:'App Demo Given'}).getByRole('radio',{name:'Pending',exact:true}).check();
  assert(await dialog.getByText('Still pending: plant training, app demo, payment of Rs. 5,000.',{exact:true}).isVisible());checks++;
  await dialog.getByRole('combobox',{name:'Handover Status'}).click();assert.equal(await page.getByRole('option',{name:'Completed',exact:true}).getAttribute('aria-disabled'),'true');await page.keyboard.press('Escape');checks++;
  assert.deepEqual(errors,[]);checks++;await page.close();
 }
 console.log('PASS '+checks+' handover completion/responsive checks; zero contract, unsaved training/demo, all pending reasons, signature optional, authoritative totals, save payload, no invoice lookup.');
 }finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

