const {chromium}=require('../.tmp/project-ui/node_modules/playwright'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});let checks=0;try{for(const width of [390,1440]){const p=await b.newPage({viewport:{width,height:1000}});let stage='Handover Done',writes=[];
await p.route('**/api/**',async route=>{const request=route.request(),url=new URL(request.url());if(!url.pathname.startsWith('/api/'))return route.continue();let data={success:true,data:[]};
if(url.pathname==='/api/projects/42/stage'){stage=request.postDataJSON().stage;writes.push(stage);data={success:true,data:{to_stage:stage}};}
else if(url.pathname==='/api/projects/42')data={success:true,data:{id:42,project_number:'QA-42',customer_name:'QA Customer',customer_phone:'9876500200',stage,system_capacity_kw:5,total_cost:1000,amount_received:1000,subsidy_applicable:1,stage_logs:[],subsidy_tracker:{portal_status:'registered'}}};
return route.fulfill({json:data});});
await p.goto('http://127.0.0.1:4208/tests/fixtures/subsidy-manual-stage.html');
for(const target of ['Subsidy Applied','Subsidy Received']){await p.getByRole('button',{name:'Change stage',exact:true}).click();const d=p.getByRole('dialog');await d.waitFor();await d.getByRole('combobox',{name:'New execution stage'}).click();const option=p.getByRole('option',{name:new RegExp(target+'$')});assert.equal(await option.getAttribute('aria-disabled'),null);await option.click();checks++;
assert.equal(await d.getByText(/Credit amount, date and UTR are managed separately/).count(),1);checks++;
await d.getByRole('button',{name:/Update Stage/i}).click();await d.waitFor({state:'hidden'});assert.equal(writes.at(-1),target);checks++;}
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));checks++;await p.close();}
console.log('PASS '+checks+' manual subsidy UI checks at 390/1440; actual stage selector with mocked API.');}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
