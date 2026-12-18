const {chromium}=require('../.tmp/project-ui/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});let checks=0;fs.mkdirSync('.tmp/handover-fixes',{recursive:true});
try{for(const width of [390,768,1440]){const page=await browser.newPage({viewport:{width,height:950}});let saved=null;const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',async route=>{const r=route.request(),url=new URL(r.url());if(!url.pathname.startsWith('/api/'))return route.continue();let body={};
 if(url.pathname.endsWith('/handover')){if(r.method()!=='GET'){saved=r.postDataJSON();body={handover:saved};}else body={handover:saved};}
 else if(url.pathname.endsWith('/amc-plans'))body={plans:[]};else if(url.pathname.includes('/invoices'))body={data:[]};
 return route.fulfill({json:body});});
 await page.goto('http://127.0.0.1:4208/tests/fixtures/project-stages.html');await page.getByRole('button',{name:'Handover',exact:true}).click();await page.getByRole('button',{name:'Update Handover',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.waitFor();
 const name=dialog.getByRole('textbox',{name:'Handover Done By'});await name.fill('QA Custom Site Engineer');assert.equal(await name.inputValue(),'QA Custom Site Engineer');checks++;
 assert.equal(await dialog.getByText('Amit Verma (Site Supervisor)',{exact:true}).count(),0);checks++;
 const training=dialog.getByRole('radiogroup',{name:'Plant Training Given'}),demo=dialog.getByRole('radiogroup',{name:'App Demo Given'});
 await training.getByRole('radio',{name:'Completed',exact:true}).check();await demo.getByRole('radio',{name:'Completed',exact:true}).check();checks++;
 await dialog.getByRole('combobox',{name:'Handover Status'}).click();const complete=page.getByRole('option',{name:'Completed',exact:true});assert.equal(await complete.getAttribute('aria-disabled'),null);await complete.click();checks++;
 await page.screenshot({path:'.tmp/handover-fixes/handover-'+width+'.png'});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));checks++;
 await dialog.getByRole('button',{name:'Save Handover Details'}).click();await dialog.waitFor({state:'hidden'});assert.equal(saved.handover_manager,'QA Custom Site Engineer');assert.equal(saved.training_completed,'Completed');assert.equal(saved.app_demo_completed,'Completed');assert.equal(saved.handover_status,'Completed');checks++;
 await page.getByRole('button',{name:'Update Handover',exact:true}).click();await dialog.waitFor();assert.equal(await dialog.getByRole('textbox',{name:'Handover Done By'}).inputValue(),'QA Custom Site Engineer');assert(await dialog.getByRole('radiogroup',{name:'App Demo Given'}).getByRole('radio',{name:'Completed',exact:true}).isChecked());checks++;
 assert.deepEqual(errors,[]);checks++;await page.close();}
 console.log('PASS '+checks+' handover UI checks at 390/768/1440; mocked API, actual form and save/reload payload.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
