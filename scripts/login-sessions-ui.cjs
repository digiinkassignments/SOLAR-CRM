const { chromium } = require('../.tmp/project-ui/node_modules/playwright');
const assert = require('node:assert/strict');
const entry = (id, recorded = true) => ({
  id,
  user_id: 1,
  full_name: 'Session QA',
  role_name: 'Sales Executive',
  device: 'Desktop · Windows',
  browser: 'Chrome 130',
  ip: '127.0.0.1',
  current: id === 'one',
  status: 'Active',
  signed_in_at: '2026-12-03T12:57:00.000Z',
  last_active_at: '2026-12-03T12:57:00.000Z',
  expires_at: '2026-12-10T12:57:00.000Z',
  location: {
    status: recorded ? 'recorded' : 'denied',
    latitude: recorded ? 26.9124 : null,
    longitude: recorded ? 75.7873 : null,
    accuracy: recorded ? 109 : null,
    captured_at: recorded ? '2026-12-03T12:57:00.000Z' : null,
  },
});
(async () => {
  const b = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  });
  try {
    for (const width of [390, 768, 1440]) {
      const p = await b.newPage({ viewport: { width, height: 1000 } });
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      let revoked = false;
      await p.route('https://tile.openstreetmap.org/**', (r) =>
        r.fulfill({
          status: 200,
          contentType: 'image/png',
          body: Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX1sAAAAASUVORK5CYII=',
            'base64'
          ),
        })
      );
      await p.route('**/api/**', (r) => {
        const u = new URL(r.request().url());
        if (!u.pathname.startsWith('/api/')) return r.continue();
        if (u.pathname.includes('/revoke')) {
          revoked = true;
          return r.fulfill({ json: { success: true } });
        }
        return r.fulfill({
          json:
            u.pathname === '/api/enquiry'
              ? { success: true, data: { fields: [] } }
              : { success: true, data: [entry('one'), entry('two', false)], total: 2 },
        });
      });
      await p.goto('http://127.0.0.1:4181/enquire');
      await p.evaluate(async () => (await import('/tests/fixtures/LoginSessionsUi.jsx')).mount());
      await p.getByText('2 sign-in records', { exact: true }).waitFor();
      await p.getByRole('tab', { name: 'Employee Sessions', exact: true }).click();
      await p.getByText('2 sign-in records · Current workspace only', { exact: true }).waitFor();
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await p.getByRole('button', { name: 'Details & map', exact: true }).click();
      const dialog = p.getByRole('dialog');
      await dialog.locator('.leaflet-container').waitFor();
      await dialog.getByText('±109 m', { exact: true }).waitFor();
      assert.equal(await dialog.locator('.leaflet-marker-icon').count(), 1);
      assert.equal(await dialog.locator('.leaflet-overlay-pane path').count(), 1);
      await dialog.getByRole('button', { name: 'Zoom in', exact: true }).click();
      await p.screenshot({ path: `.tmp/sessions-map-${width}.png` });
      assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      await p.getByRole('button', { name: 'Details', exact: true }).click();
      await dialog.getByText(/Location permission denied/).waitFor();
      assert.equal(await dialog.locator('.leaflet-container').count(), 0);
      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      await p.getByRole('button', { name: 'Revoke', exact: true }).nth(1).click();
      await p.getByRole('button', { name: 'Confirm sign out', exact: true }).click();
      await p.waitForTimeout(400);
      assert(revoked);
      await p.screenshot({ path: `.tmp/sessions-${width}.png`, fullPage: true });
      assert.deepEqual(errors, []);
      await p.close();
      console.log(
        'PASS session layout, map, accuracy circle, missing location and revoke ' + width
      );
    }
    const p = await b.newPage();
    await p.route('**/api/**', (r) => {
      if (!new URL(r.request().url()).pathname.startsWith('/api/')) return r.continue();
      r.fulfill({ json: { success: true, data: { fields: [] } } });
    });
    await p.goto('http://127.0.0.1:4181/enquire');
    await p.evaluate(async () => (await import('/tests/fixtures/LoginSessionsUi.jsx')).mount(3));
    assert.equal(await p.getByRole('tab', { name: 'Employee Sessions' }).count(), 0);
    const outcomes = await p.evaluate(async () => {
      const { captureSignInLocation: c } = await import('/src/utils/signInLocation.js');
      const env = (f) => ({
        isSecureContext: true,
        navigator: { geolocation: { getCurrentPosition: f } },
      });
      return [
        await c(env((ok) => ok({ coords: { latitude: 0, longitude: 0, accuracy: 109 } }))),
        await c(env((ok, fail) => fail({ code: 1 }))),
        await c(env((ok, fail) => fail({ code: 2 }))),
        await c(
          env(() => {}),
          10
        ),
        await c({ isSecureContext: true, navigator: {} }),
        await c({ isSecureContext: false, navigator: {} }),
      ];
    });
    assert.deepEqual(
      outcomes.map((v) => v.status),
      ['recorded', 'denied', 'unavailable', 'timeout', 'unsupported', 'insecure']
    );
    assert.equal(outcomes[0].latitude, 0);
    console.log('PASS employee UI isolation and optional geolocation outcomes');
    for (const role of [1, 2]) {
      await p.evaluate(async role => (await import('/tests/fixtures/LeadSidebar.jsx')).mount(role), role);
      await p.waitForTimeout(250);
      const entries = p.getByText('Login & Sessions', {exact: true});
      assert.equal((await entries.count()) > 0, role === 1);
    }
    console.log('PASS Login & Sessions sidebar entry appears only for Admin');

    await p.close();
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
