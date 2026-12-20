// Real browser scheduling; synthetic private data, mocked API, no provider.
const {chromium}=require('../.tmp/project-ui/node_modules/playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});let checks=0;
try{const p=await browser.newPage({viewport:{width:1440,height:950}});await p.addInitScript(()=>localStorage.setItem('token','qa.token'));const pending=[];let mode='identity',account=1;
const rows=title=>[{id:'11111111-1111-4111-8111-111111111111',title}];
await p.route('**/api/**',async route=>{const request=route.request(),url=new URL(request.url());if(!url.pathname.startsWith('/api/'))return route.continue();
let data=[];if(url.pathname.endsWith('/settings'))data={enabled:true,configured:true,voice:false};
else if(url.pathname.endsWith('/conversations')){
 if(mode==='identity'&&account===1){pending.push(()=>route.fulfill({json:{success:true,data:rows('QA OLD TENANT PRIVATE')}}));return;}
 if(mode==='search'&&url.searchParams.get('search')==='old'){pending.push(()=>route.fulfill({json:{success:true,data:rows('QA STALE SEARCH')}}));return;}
 data=rows(mode==='search'?'QA CURRENT SEARCH':'QA NEW TENANT');
}return route.fulfill({json:{success:true,data}});});
await p.goto('http://127.0.0.1:4208/tests/fixtures/solops-ai.html');await p.getByRole('button',{name:'Open SolOps AI',exact:true}).click();await p.getByRole('button',{name:'history',exact:true}).click();
await p.waitForFunction(()=>document.querySelector('input')!==null);await p.waitForTimeout(400);assert.equal(pending.length,1);checks++;
account=2;await p.getByRole('button',{name:'Switch QA company account'}).click();assert.equal(await p.getByRole('complementary',{name:'SolOps AI assistant'}).count(),0);checks++;
await pending.shift()();await p.getByRole('button',{name:'Open SolOps AI',exact:true}).click();await p.getByRole('button',{name:'history',exact:true}).click();await p.getByText('QA NEW TENANT',{exact:true}).waitFor();assert.equal(await p.getByText('QA OLD TENANT PRIVATE',{exact:true}).count(),0);checks++;
mode='search';await p.getByLabel('Search conversations').fill('old');await p.waitForTimeout(400);assert.equal(pending.length,1);checks++;
await p.getByLabel('Search conversations').fill('current');await p.getByText('QA CURRENT SEARCH',{exact:true}).waitFor();await pending.shift()();await p.waitForTimeout(100);assert.equal(await p.getByText('QA STALE SEARCH',{exact:true}).count(),0);checks++;
await p.getByRole('button',{name:'Close SolOps AI'}).click();await p.getByRole('button',{name:'Open SolOps AI',exact:true}).click();assert.equal(await p.getByLabel('Search conversations').inputValue(),'current');checks++;
console.log('PASS '+checks+' late-history/tenant-remount/search-order/close-reopen browser checks; no provider.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
