// Browser -> real HTTP/session/AI orchestration -> real CRM/MySQL. Inference is deterministic synthetic QA.
// Reuses the isolated auth-suite fixture in memory; never edits it or opens production data.
// Requires disposable MySQL127.0.0.1:3317 and the existing local Vite127.0.0.1:4198.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
for(const scheme of ['http','https']){const transport=require('node:'+scheme);for(const method of ['request','get']){const original=transport[method];transport[method]=function(input,...rest){const host=typeof input==='string'||input instanceof URL?new URL(input).hostname:String(input?.hostname||input?.host||'127.0.0.1').split(':')[0];if(!['127.0.0.1','localhost','[::1]'].includes(host))throw Error('External HTTP blocked in synthetic browser QA');return original.call(this,input,...rest);};}}
const root=path.resolve(__dirname,'..'),fixture=path.join(root,'solar_crm_backend/tests/integration/solopsAiAuth.mysql.cjs');
let source=fs.readFileSync(fixture,'utf8');
const middleware="app.use(require('../../middleware/sessionGuard'));";
if(!source.includes(middleware)||!source.includes(" console.log('PASS '+checks"))throw Error('QA fixture contract changed; review wrapper');
source=source.replace(middleware,`let browserQa=false;app.use((req,res,next)=>{if(!browserQa)return next();db.query('SELECT id,full_name,email FROM users WHERE id=1').then(([[actor]])=>require('../../services/solopsAi/provider').withSyntheticQa(db,actor,next)).catch(next);});${middleware}`);
const callback=' await ('+browserJourney.toString()+')();';
source=source.replace(" console.log('PASS '+checks",callback+"\n console.log('PASS '+checks");
const mod=new Module(fixture,module);mod.filename=fixture;mod.paths=Module._nodeModulePaths(path.dirname(fixture));mod._compile(source,fixture);

async function browserJourney(){
 browserQa=true;process.env.GEMINI_API_KEY='synthetic-fixture-only';process.env.GEMINI_MODEL='gemini-3.5-flash-lite';
 const actualProvider=require('../../services/solopsAi/provider');let inferenceCalls=0;
 actualProvider.stream=async(_system,contents)=>{inferenceCalls++;const last=contents.at(-1),parts=last.parts||[];if(parts.some(p=>p.functionResponse))return {content:{role:'model',parts:[{text:'Synthetic QA provider: review the CRM result shown below.'}]},usage:{input:0,output:0}};const utter=parts.map(p=>p.text||'').join(' ');let call;
 if(/read the created lead/i.test(utter)){const [[lead]]=await db.query("SELECT id FROM leads WHERE customer_name='QA Browser Journey' ORDER BY id DESC LIMIT 1");call={name:'lead_get',args:{id:lead.id}};}
 else call={name:'lead_create',args:/QA Browser Journey/.test(utter)?{customer_name:'QA Browser Journey',mobile_number:'9876500197',next_action:'Call',next_follow_up_date:'2027-01-11',next_follow_up_time:'11:00'}:{}};
 return {content:{role:'model',parts:[{functionCall:call}]},usage:{input:0,output:0}};};
 const nativeFetch=global.fetch;global.fetch=(url,opts)=>{const target=new URL(String(url));if(!['127.0.0.1','localhost'].includes(target.hostname))throw Error('External network blocked in browser real-HTTP QA');return nativeFetch(url,opts);};
 const {chromium}=require(path.join(process.cwd(),'.tmp/project-ui/node_modules/playwright'));const out=path.join(process.cwd(),'.tmp/solops-ai');fs.mkdirSync(out,{recursive:true});let browser;
 app.use(async(req,res,next)=>{if(req.url.startsWith('/api/'))return next();try{const response=await nativeFetch((process.env.SOLOPS_AI_UI_ORIGIN||'http://127.0.0.1:4208')+req.url);res.status(response.status);response.headers.forEach((v,k)=>{if(!['content-encoding','content-length','transfer-encoding'].includes(k))res.setHeader(k,v);});res.send(Buffer.from(await response.arrayBuffer()));}catch(e){next(e);}});
 const browserOrigin='http://127.0.0.1:'+server.address().port;
 try{
  browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=127.0.0.1;localhost;[::1]']});
  const context=await browser.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});await context.addInitScript(token=>localStorage.setItem('token',token),tokens[1]);const page=await context.newPage(),browserErrors=[];page.on('pageerror',e=>browserErrors.push(e.message));
  await page.goto(browserOrigin+'/tests/fixtures/solops-ai.html',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Open SolOps AI',exact:true}).click();
  await page.getByLabel('Message SolOps AI').fill('Create a lead');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByLabel(/customer name/i).waitFor({timeout:30000});ok(true,'Real browser displays source required fields');
  await page.screenshot({path:path.join(out,'real-http-required-fields.png')});
  await page.getByLabel('Message SolOps AI').fill('Name QA Browser Journey, mobile 9876500197, call on 11 January 2027 at 11:00');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByRole('button',{name:'Confirm action',exact:true}).waitFor({timeout:30000});
  const [[before]]=await db.query("SELECT COUNT(*) n FROM leads WHERE customer_name='QA Browser Journey'");ok(Number(before.n)===0,'Browser preview has not persisted the lead');
  await page.screenshot({path:path.join(out,'real-http-confirmation.png')});await page.getByRole('button',{name:'Confirm action',exact:true}).click();await page.getByText('Reviewed / closed',{exact:true}).waitFor({timeout:30000});
  const [createdRows]=await db.query("SELECT id,mobile_number FROM leads WHERE customer_name='QA Browser Journey'");const created=createdRows[0];ok(createdRows.length===1&&!!created?.id&&created.mobile_number==='9876500197','Browser confirmation persisted actual source lead');
  const [saved]=await db.query("SELECT details_json FROM solops_ai_executions WHERE state='success' AND tool_name='lead_create'");ok(saved.some(row=>row.details_json.includes('\"id\":'+created.id)),'Browser operation has persisted execution audit');
  await page.getByLabel('Message SolOps AI').fill('Read the created lead');await page.getByRole('button',{name:'Send',exact:true}).click();await page.getByText(/Verified CRM result.*lead get/).waitFor({timeout:30000});await page.getByRole('button',{name:'Stop',exact:true}).waitFor({state:'hidden'});await page.getByRole('button',{name:'Open record',exact:true}).last().waitFor();ok(true,'Actual read returns navigation action');
  await page.screenshot({path:path.join(out,'real-http-result-1440.png')});await page.getByRole('button',{name:'Open record',exact:true}).last().click();ok(new URL(page.url()).pathname==='/leads'&&new URL(page.url()).searchParams.get('edit')===String(created.id),'Record navigation uses actual persisted lead ID');await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(out,'real-http-result-390.png')});ok(!(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2)),'Real HTTP panel fits mobile viewport');
  await page.getByRole('button',{name:'history',exact:true}).click();await page.getByRole('button',{name:'Continue',exact:true}).first().waitFor();ok(true,'Browser reads actual persisted conversation history');
  ok(inferenceCalls>=4,'Deterministic provider traversed actual agent orchestration');ok(browserErrors.length===0,'No browser runtime errors in real HTTP journey');
  fs.writeFileSync(path.join(out,'browser-real-http.json'),JSON.stringify({provider:'Deterministic synthetic stub; no live inference',api:'Actual local Express/sessionGuard/CRM handlers; fixed tenant/master adapters',database:'Disposable local MySQL',checks:10,record_id:created.id,inference_calls:inferenceCalls,screenshots:['real-http-required-fields.png','real-http-confirmation.png','real-http-result-1440.png','real-http-result-390.png']},null,2));
  console.log('PASS browser real HTTP/persisted-session/CRM/MySQL journey; deterministic provider only.');
 }finally{if(browser)await browser.close();global.fetch=nativeFetch;}
 browserQa=false;

}

