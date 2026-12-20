'use strict';
const {chromium}=require('../.tmp/project-ui/node_modules/playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});let checks=0;
try{for(const width of [390,1440]){const page=await browser.newPage({viewport:{width,height:1000}});let provider=0,prepares=[];
 await page.addInitScript(()=>localStorage.setItem('token','qa.token'));
 await page.route('**/api/**',async route=>{const request=route.request(),p=new URL(request.url()).pathname;if(!p.startsWith('/api/'))return route.continue();let data=[];
  if(p.endsWith('/settings'))data={enabled:true,actions:true,read_only:false,configured:true,voice:false};
  if(p.endsWith('/messages'))provider++;
  if(p==='/api/solops-ai/conversations'&&request.method()==='POST')data={id:'11111111-1111-4111-8111-111111111111'};
  if(p.endsWith('/preview')){const body=request.postDataJSON(),rows=body.rows||body.items||body.leads;data={data:rows.map((r,index)=>({row:index+1,error:null})),duplicate_count:0};}
  if(p.endsWith('/prepare')){prepares.push({path:p,body:request.postDataJSON()});data={id:'22222222-2222-4222-8222-222222222222',kind:'confirmation',tool:'customer_attachment_import',payload_hash:'a'.repeat(64),fields:{},message:'Review local attachment'};}
  await route.fulfill({json:{success:true,data}});
 });
 await page.goto((process.env.SOLOPS_AI_UI_ORIGIN||'http://127.0.0.1:4208')+'/tests/fixtures/solops-ai.html');await page.getByRole('button',{name:'Open SolOps AI',exact:true}).click();
 await page.getByRole('button',{name:'Attach spreadsheet',exact:true}).click();await page.getByLabel('Import into',{exact:true}).click();await page.getByRole('option',{name:'Customers',exact:true}).click();
 await page.locator('input[type=file]').setInputFiles({name:'qa-customers.csv',mimeType:'text/csv',buffer:Buffer.from('customer_name,mobile_number,solar_requirement,email\nQA Customer,9876500771,Residential,qa@example.invalid\n')});
 await page.getByRole('button',{name:'Check rows',exact:true}).click();await page.getByText('1 reviewed - 0 duplicates will be skipped',{exact:true}).waitFor();assert.equal(prepares.length,0);assert.equal(provider,0);checks+=2;
 await page.getByRole('button',{name:'Prepare import',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});assert.equal(prepares[0].body.rows[0].customer_name,'QA Customer');assert(!('leads'in prepares[0].body));assert.equal(provider,0);checks+=3;
 await page.getByRole('button',{name:'Attach spreadsheet',exact:true}).click();await page.getByLabel('Import into',{exact:true}).click();await page.getByRole('option',{name:'Inventory catalogue',exact:true}).click();
 await page.locator('input[type=file]').setInputFiles({name:'qa-stock.csv',mimeType:'text/csv',buffer:Buffer.from('category_id,name,unit,unit_price,gst_rate,min_stock_level,reorder_level,current_stock\n1,QA Panel,Nos,40,18,5,10,2\n1,QA Cable,Meter,20,18,5,10,0\n')});
 await page.getByRole('button',{name:'Check rows',exact:true}).click();await page.getByText('2 reviewed - 0 duplicates will be skipped',{exact:true}).waitFor();await page.getByLabel('Row to prepare',{exact:true}).click();await page.getByRole('option',{name:'Row 2: QA Cable',exact:true}).click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);checks++;
 await page.getByRole('button',{name:'Prepare selected row',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});assert.equal(prepares[1].body.items.length,1);assert.equal(prepares[1].body.items[0].name,'QA Cable');assert.equal(prepares[1].body.items[0].current_stock,0);assert.equal(provider,0);checks+=4;
 await page.screenshot({path:'.tmp/solops-ai/record-import-'+width+'.png'});await page.close();
 }console.log('PASS '+checks+' local record import browser checks; mocked API, actual CSV parser, no provider.');}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

