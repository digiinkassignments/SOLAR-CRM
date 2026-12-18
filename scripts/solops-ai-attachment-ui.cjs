'use strict';
const {chromium}=require('../.tmp/project-ui/node_modules/playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});let checks=0;
try{for(const width of [390,1440]){const page=await browser.newPage({viewport:{width,height:950}});page.on('pageerror',e=>console.error('Browser:',e.message));let previewCalls=0,prepared=0,providerCalls=0;
await page.addInitScript(()=>localStorage.setItem('token','qa.token'));
await page.route('**/api/**',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname;if(!p.startsWith('/api/'))return route.continue();let data=[];
if(p.endsWith('/settings'))data={enabled:true,actions:true,read_only:false,configured:true,voice:false};
if(p.endsWith('/conversations')&&req.method()==='POST')data={id:'11111111-1111-4111-8111-111111111111',title:'Attachment QA'};
if(p.endsWith('/messages'))providerCalls++;
if(p.endsWith('/import/leads/preview')){previewCalls++;const b=req.postDataJSON();assert.equal(b.leads[0].customer_name,'QA Attached');assert.equal(b.leads[0].mobile_number,'9876500166');data={data:[{row:1,duplicate:false}],duplicate_count:0};}
if(p.endsWith('/import/leads/prepare')){prepared++;data={kind:'confirmation',id:'22222222-2222-4222-8222-222222222222',tool:'lead_attachment_import',payload_hash:'qa-import',fields:req.postDataJSON(),missing:[],expires_ms:Date.now()+600000,description:'Import reviewed rows locally.'};}
return route.fulfill({json:{success:true,data}});});
await page.goto((process.env.SOLOPS_AI_UI_ORIGIN||'http://127.0.0.1:4208')+'/tests/fixtures/solops-ai.html');await page.getByRole('button',{name:'Open SolOps AI',exact:true}).click();await page.getByRole('button',{name:'Attach lead spreadsheet'}).click();
if(width===390)await page.locator('input[type=file]').setInputFiles({name:'synthetic.csv',mimeType:'text/csv',buffer:Buffer.from('customer_name,mobile_number\nQA Attached,9876500166\n')});
else{const XLSX=require('../solar_crm_frontend/node_modules/xlsx'),workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,XLSX.utils.json_to_sheet([{customer_name:'QA Attached',mobile_number:'9876500166'}]),'QA');await page.locator('input[type=file]').setInputFiles({name:'synthetic.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:XLSX.write(workbook,{type:'buffer',bookType:'xlsx'})});}
await page.getByRole('button',{name:'Check rows',exact:true}).click();await page.getByText('1 reviewed · 0 duplicates will be skipped').waitFor();assert.equal(previewCalls,1);checks++;
await page.getByRole('button',{name:'Prepare import',exact:true}).click();await page.getByRole('button',{name:'Confirm action',exact:true}).waitFor();assert.equal(prepared,1);assert.equal(providerCalls,0);checks+=2;
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);checks++;
await page.screenshot({path:'.tmp/solops-ai/attachment-'+width+'.png'});await page.close();}
console.log('PASS '+checks+' attachment browser checks; actual CSV parser, mocked CRM API, no Gemini.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
