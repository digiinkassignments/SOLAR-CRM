const assert = require('node:assert/strict');
const { chromium } = require('../.tmp/project-ui/node_modules/playwright');
const origin = process.env.PWA_QA_URL || 'http://127.0.0.1:4195';
const user = { id: 1, role_id: 1, role_name: 'Super Admin', full_name: 'QA Admin', is_password_changed: 1, permissions: ['*'] };
async function mocks(page) {
  await page.route('https://fonts.googleapis.com/**', route => route.abort());
  await page.route('https://fonts.gstatic.com/**', route => route.abort());
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    let data = [];
    if (path.includes('subscription')) data = { status: 'Active', plan: { max_users: 0 } };
    if (path === '/api/settings') data = { company_name: 'QA Solar', company_logo: '/apple-touch-icon.png' };
    if (path === '/api/stock/report') data = {};
    if (path === '/api/customers/directory') data = { rows: [], totals: {}, cards: {}, pages: 1, options: { owners: [], sources: [], stages: [] } };
    return route.fulfill({ json: { success: true, data, total: 0, pagination: { total: 0, page: 1, limit: 20 } } });
  });
}
async function fits(page, label) {
  const result = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
  assert(result.scroll <= result.width + 1, `${label}: horizontal page overflow ${JSON.stringify(result)}`);
  const dialog = page.getByRole('dialog');
  if (await dialog.count()) {
    const box = await dialog.boundingBox();
    assert(box.x >= 0 && box.x + box.width <= result.width + 1, `${label}: dialog clipped`);
    assert(box.y >= 0 && box.height <= await page.evaluate(() => innerHeight), `${label}: dialog height`);
  }
}
(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    for (const width of (process.env.PWA_QA_WIDTHS === 'none' ? [] : (process.env.PWA_QA_WIDTHS || '320,390,430,768,1440').split(',').map(Number))) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: width < 600, hasTouch: width < 600, serviceWorkers: 'block' });
      await context.addInitScript(user => {
        localStorage.setItem('solar_crm_tour_done', 'true');
        localStorage.setItem('token', 'qa.token'); localStorage.setItem('user', JSON.stringify(user));
      }, user);
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await mocks(page);
      for (const path of ['/stock', '/quotations', '/invoices', '/leads', '/settings', '/customers']) {
        await page.goto(origin + path); await page.locator('main').waitFor();
        await page.waitForTimeout(650); await fits(page, `${width} ${path}`);
        if (width < 600 && path === '/stock') {
          await page.getByRole('button', { name: 'Add New Item', exact: true }).first().click();
          await page.getByRole('dialog').waitFor(); await page.waitForTimeout(300); await fits(page, 'stock form ' + width);
          assert.equal(await page.getByRole('dialog').locator('input.MuiInputBase-input').first().evaluate(el => getComputedStyle(el).fontSize), '16px');
          await page.screenshot({ path: `.tmp/pwa-stock-form-${width}.png` });
          await page.keyboard.press('Escape');
        }
        if (width < 600 && path === '/quotations') {
          await page.getByRole('button', { name: 'New Quotation', exact: true }).click();
          await page.getByRole('dialog').waitFor(); await page.waitForTimeout(300); await fits(page, 'quotation form ' + width);
          await page.screenshot({ path: `.tmp/pwa-quotation-form-${width}.png` });
          await page.keyboard.press('Escape');
        }
        if (width < 600 && path === '/invoices') {
          await page.getByRole('button', { name: 'Create invoice', exact: true }).first().click();
          await page.getByRole('dialog').waitFor(); await page.waitForTimeout(300); await fits(page, 'invoice form ' + width);
          await page.screenshot({ path: `.tmp/pwa-invoice-form-${width}.png` });
          await page.keyboard.press('Escape');
        }
        await page.screenshot({ path: `.tmp/pwa-${path.slice(1)}-${width}.png` });
      }
      if (width < 900) await page.getByLabel('toggle sidebar', { exact: true }).click();
      await page.getByLabel('Install Solar CRM', { exact: true }).filter({ visible: true }).click();
      await page.getByText('Your CRM, one tap away', { exact: true }).waitFor(); await fits(page, 'install ' + width);
      await page.getByLabel('Close installation guide').click();
      assert.deepEqual(errors, [], `${width}: page errors`);
      await context.close(); console.log('PASS responsive pages, navigation, forms and install guide:', width);
    }
    // iPhone manual installation instructions and standalone-only navigation.
    for (const standalone of [false, true]) {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', serviceWorkers: 'block' });
      await context.addInitScript(({user, standalone}) => {
        Object.defineProperty(navigator, 'standalone', { value: standalone });
        localStorage.setItem('token', 'qa.token'); localStorage.setItem('user', JSON.stringify(user)); localStorage.setItem('solar_crm_tour_done', 'true');
      }, {user, standalone});
      const page = await context.newPage(); await mocks(page); await page.goto(origin + '/stock');
      await page.locator('main').waitFor();
      if (standalone) {
        await page.getByLabel('Go back', {exact:true}).waitFor(); await fits(page, 'standalone');
        assert.equal(await page.getByLabel('Install Solar CRM', {exact:true}).count(), 0);
        await page.getByRole('button',{name:'Transactions Log',exact:true}).click();
        await page.waitForURL(/\/stock\/transactions$/);
        await page.getByLabel('Go back',{exact:true}).click();await page.waitForURL(/\/stock$/);
      } else {
        await page.getByLabel('toggle sidebar', {exact:true}).click();
        await page.getByLabel('Install Solar CRM', {exact:true}).filter({visible:true}).click();
        await page.getByText(/Open this CRM in Safari/).waitFor();
        await page.getByText(/^3\. Add to Home Screen$/).waitFor();
        await page.screenshot({path:'.tmp/pwa-iphone-install.png'});
      }
      await context.close();
    }
    // Role-specific shells retain usable menus and fit narrow phone screens.
    for (const [role_id, role_name, prefix] of [[2,'Manager','/manager'],[3,'Sales','/sales'],[4,'Engineer','/engineer'],[5,'Finance','/finance'],[6,'Application Manager','/applications']].filter(([id])=>!process.env.PWA_QA_ROLES || process.env.PWA_QA_ROLES.split(',').map(Number).includes(id))) {
      const context = await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
      await context.addInitScript(user => {localStorage.setItem('token','qa.token');localStorage.setItem('user',JSON.stringify(user));localStorage.setItem('solar_crm_tour_done','true');}, {...user,role_id,role_name});
      const page=await context.newPage(), errors=[];page.on('pageerror',e=>errors.push(e.message));await mocks(page);
      await page.goto(origin+prefix+([3,5].includes(role_id)?'/invoices':'/projects'));await page.locator('main').waitFor();await fits(page,role_name);
      const toggle=page.getByLabel('toggle sidebar',{exact:true});
      if(await toggle.count())await toggle.click();else await page.locator('.crm-navbar button').first().click();
      await page.getByLabel('Install Solar CRM',{exact:true}).filter({visible:true}).waitFor();
      assert.deepEqual(errors,[],role_name);await context.close();console.log('PASS role shell:',role_name);
    }
    const loginContext = await browser.newContext({viewport:{width:390,height:400},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    const login = await loginContext.newPage();await mocks(login);await login.goto(origin+'/');
    await login.getByRole('button',{name:'Sign in',exact:true}).waitFor();
    await login.getByLabel('Install Solar CRM',{exact:true}).scrollIntoViewIfNeeded();
    await fits(login,'short viewport login');
    assert(await login.getByLabel('Install Solar CRM',{exact:true}).isVisible());
    assert.equal(await login.locator('#identifier-input').getAttribute('autocomplete'),'username');
    await login.screenshot({path:'.tmp/pwa-login-short.png'});await loginContext.close();
    console.log('PASS iPhone instructions, standalone navigation, and short-height login scrolling');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});



