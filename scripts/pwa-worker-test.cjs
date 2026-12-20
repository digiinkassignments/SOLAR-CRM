const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('../.tmp/project-ui/node_modules/playwright');
const root = path.resolve(__dirname, '../solar_crm_frontend/dist');
let workerRevision = 1;
const types = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('Cache-Control', 'no-store');
  if (url.pathname.startsWith('/api/')) { res.setHeader('Content-Type','application/json'); return res.end(JSON.stringify({success:true,data:[],private:'never-cache-crm-records'})); }
  if (url.pathname.startsWith('/uploads/')) return res.end('private-upload-never-cache');
  const file = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
  const target = fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(root,'index.html');
  res.setHeader('Content-Type',types[path.extname(target)] || 'application/octet-stream');
  if (url.pathname.startsWith('/assets/')) res.setHeader('Cache-Control','public,max-age=31536000,immutable');
  let body = fs.readFileSync(target);
  if (url.pathname === '/sw.js') body=body.toString().replace(/solar-crm-public-[a-f\d]+/,`solar-crm-public-qa${workerRevision}`);
  res.end(body);
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${server.address().port}`;
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try {
    const context=await browser.newContext(),page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/');await page.getByRole('button',{name:'Sign in',exact:true}).waitFor();
    await page.evaluate(async()=>{await navigator.serviceWorker.ready;if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));});
    const manifest=await page.evaluate(async()=> (await fetch('/site.webmanifest')).json());
    assert.equal(manifest.name,'Solar CRM');assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'/');
    assert.equal(await page.locator('meta[name="apple-mobile-web-app-capable"]').getAttribute('content'),'yes');
    for(const icon of manifest.icons){const response=await page.request.get(origin+icon.src);assert.equal(response.status(),200);assert.match(response.headers()['content-type'],/^image\/png/);}
    await page.reload();await page.getByRole('button',{name:'Sign in',exact:true}).waitFor();
    await page.evaluate(async()=>{await fetch('/api/private-record');await fetch('/uploads/private-file');await fetch('/api/auth/login',{method:'POST',body:'test'});});
    const cached=await page.evaluate(async()=>{const result=[];for(const key of await caches.keys())for(const request of await(await caches.open(key)).keys())result.push(new URL(request.url).pathname);return result;});
    assert(cached.includes('/offline.html'));assert(cached.some(x=>x.startsWith('/assets/')));
    assert(!cached.some(x=>/^\/(api|uploads)(\/|$)/.test(x)));assert(!cached.includes('/'));assert(!cached.includes('/index.html'));
    await context.setOffline(true);
    await page.getByText("You're offline. Reconnect before saving changes.",{exact:true}).waitFor();
    assert.equal(await page.evaluate(async()=>{try{await fetch('/api/private-record');return 'cached';}catch{return 'network required';}}),'network required');
    await page.goto(origin+'/customers?offline-test=true');
    await page.getByRole('heading',{name:"You're offline",exact:true}).waitFor();
    assert.equal(await page.locator('body').innerText().then(s=>s.includes('never-cache-crm-records')),false);
    await context.setOffline(false);await page.getByRole('button',{name:'Try again',exact:true}).click();
    await page.getByRole('button',{name:'Sign in',exact:true}).waitFor();
    const field=page.locator('input').filter({visible:true}).first();await field.fill('unsaved@example.com');
    workerRevision=2;
    await page.evaluate(async()=>{const registration=await navigator.serviceWorker.getRegistration();await registration.update();});
    await page.getByRole('button',{name:'Update now',exact:true}).waitFor();
    assert.equal(await field.inputValue(),'unsaved@example.com');
    await page.getByRole('button',{name:'Update now',exact:true}).click();
    await page.waitForTimeout(500);await page.getByRole('button',{name:'Sign in',exact:true}).waitFor();
    assert.equal(await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return Boolean(r.waiting);}),false);
    assert.deepEqual(errors,[]);
    console.log('PASS manifest/icons, SW activation, public-only cache, offline navigation/API privacy, reconnect, non-disruptive update and explicit reload');
    await context.close();
  }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
