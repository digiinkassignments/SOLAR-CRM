const {
  chromium
} = require('../.tmp/project-ui/node_modules/playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true
  });
  let checks = 0;
  for (const width of [390, 1440]) {
    const page = await browser.newPage({
      viewport: {
        width,
        height: 900
      },
      serviceWorkers: 'block'
    });
    let saves = 0,
      retries = 0;
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const data = {
      settings: {
        version: 1,
        pages: [{
          id: '123',
          name: 'Amprisia Page'
        }],
        form_mode: 'all',
        selected_form_ids: [],
        mapping: {},
        forms: {},
        include_answers: true
      },
      version: 'initial',
      enabled: true,
      has_access_token: true,
      has_app_secret: true,
      webhook_key: 'verify-token-long-enough',
      api_version: 'v26.0',
      app_id: '456',
      advanced_mode: true,
      jobs: [{
        leadgen_id: '777',
        form_id: '555',
        page_id: '123',
        status: 'failed',
        last_error: 'Reconnect Meta access, then retry.',
        received_at: '2026-12-10T10:00:00Z'
      }],
      events: [],
      stats: {
        failed: 1
      },
      total: 1,
      page: 1
    };
    await page.route('**/api/**', async route => {
      const url = new URL(route.request().url());
      if (!url.pathname.startsWith('/api/')) return route.continue();
      let result = data;
      const req = route.request();
      if (url.pathname.endsWith('/workspace') && req.method() === 'PUT') {
        const body = req.postDataJSON();
        data.settings = body.settings;
        data.enabled = body.enabled;
        data.version = 'saved-' + ++saves;
        result = data;
      } else if (url.pathname.endsWith('/forms')) result = {
        forms: [{
          id: '555',
          page_id: '123',
          name: 'Solar Enquiry',
          fields: [{
            key: 'full_name',
            label: 'Full name'
          }, {
            key: 'phone_number',
            label: 'Phone number'
          }]
        }]
      };else if (url.pathname.endsWith('/preview')) result = {
        customer_name: 'Preview Customer',
        mobile_number: '9876543210'
      };else if (url.pathname.endsWith('/retry')) {
        retries++;
        result = {};
      } else if (url.pathname.endsWith('/pages')) result = {
        pages: [{
          id: '123',
          name: 'Amprisia Page'
        }, {
          id: '124',
          name: 'Second Page'
        }],
        ticket: 'encrypted-ticket'
      };
      await route.fulfill({
        json: {
          success: true,
          data: result,
          message: 'Saved successfully'
        }
      });
    });
    await page.goto('http://127.0.0.1:4198/tests/fixtures/meta-lead-ads.html');
    await page.getByText('Connected Facebook Pages', {
      exact: true
    }).waitFor();
    await page.getByRole('button', {
      name: 'Load forms',
      exact: true
    }).click();
    await page.getByText('Solar Enquiry', {
      exact: true
    }).first().waitFor();
    await page.getByRole('button', {
      name: 'Map fields',
      exact: true
    }).click();
    await page.getByRole('button', {
      name: 'Preview mapping',
      exact: true
    }).click();
    await page.getByText(/Preview: Preview Customer/).waitFor();
    await page.getByRole('button', {
      name: 'Use this mapping',
      exact: true
    }).click();
    await page.getByRole('button', {
      name: 'Save Meta settings',
      exact: true
    }).click();
    await page.getByRole('button', {
      name: 'Discover Pages',
      exact: true
    }).waitFor({
      state: 'visible'
    });
    await page.getByRole('button', {
      name: 'Retry this lead',
      exact: true
    }).click();
    assert.equal(retries, 1);
    assert.equal(saves, 1);
    assert.equal(errors.length, 0, errors.join('\n'));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal overflow ' + width);
    await page.screenshot({
      path: '.tmp/meta-selfservice/ui-' + width + '.png',
      fullPage: true
    });
    checks += 5;
    await page.close();
  }
  await browser.close();
  console.log(checks + ' Meta UI checks passed');
})().catch(e => {
  console.error(e);
  process.exit(1);
});
