const {
    chromium
  } = require('../.tmp/project-ui/node_modules/playwright'),
  assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true
  });
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({
        viewport: {
          width,
          height: 950
        },
        serviceWorkers: 'block'
      });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      let saved = false,
        tested = false;
      const data = {
        version: 'new',
        config: {
          host: '',
          port: 587,
          encryption: 'TLS',
          username: '',
          from_email: '',
          from_name: '',
          reply_to: ''
        },
        enabled: false,
        has_password: false,
        events: []
      };
      await page.route('**/api/**', async r => {
        const u = new URL(r.request().url());
        if (!u.pathname.startsWith('/api/')) return r.continue();
        if (r.request().method() === 'PUT') {
          const b = r.request().postDataJSON();
          assert.equal(b.password, 'APP_PASSWORD_TEST');
          assert.equal(b.config.from_email, 'sales@client.test');
          data.config = {
            ...b.config,
            port: Number(b.config.port)
          };
          data.enabled = b.enabled;
          data.version = '1';
          data.has_password = true;
          saved = true;
        } else if (u.pathname.endsWith('/verify')) data.verified_at = '2026-12-11T10:00:00Z';else if (u.pathname.endsWith('/test')) {
          tested = true;
          data.events = [{
            id: 1,
            category: 'connection_test',
            subject: 'Your company email connection is working',
            recipient: 'admin@client.test',
            status: 'accepted',
            created_at: '2026-12-11T10:00:00Z'
          }];
        }
        await r.fulfill({
          json: {
            success: true,
            data,
            message: 'Company email updated successfully.'
          }
        });
      });
      await page.goto('http://127.0.0.1:4198/tests/fixtures/tenant-email.html');
      await page.getByLabel('Sender email', {
        exact: true
      }).fill('sales@client.test');
      await page.getByLabel('SMTP hostname', {
        exact: true
      }).fill('smtp.client.test');
      await page.getByLabel('SMTP username', {
        exact: true
      }).fill('sales@client.test');
      await page.getByLabel('SMTP password / app password', {
        exact: true
      }).fill('APP_PASSWORD_TEST');
      assert(await page.getByRole('button', {
        name: 'Check connection',
        exact: true
      }).isDisabled());
      await page.getByRole('button', {
        name: 'Save email settings',
        exact: true
      }).click();
      await page.getByRole('button', {
        name: 'Check connection',
        exact: true
      }).click();
      await page.getByText('Connection verified', {
        exact: true
      }).waitFor();
      assert.equal(await page.getByLabel('SMTP password / app password', {
        exact: true
      }).inputValue(), '');
      await page.getByRole('button', {
        name: 'Send test email',
        exact: true
      }).click();
      await page.getByText('Accepted by provider', {
        exact: true
      }).waitFor();
      assert(saved && tested);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.deepEqual(errors, []);
      await page.screenshot({
        path: '.tmp/tenant-mail/ui-' + width + '.png',
        fullPage: true
      });
      await page.close();
      console.log('PASS save, secret masking, verify, test delivery and responsive layout ' + width);
    }
  } finally {
    await browser.close();
  }
})().catch(e => {
  console.error(e);
  process.exit(1);
});
