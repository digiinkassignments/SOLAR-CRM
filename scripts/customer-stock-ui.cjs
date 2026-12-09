const {
  chromium
} = require('../.tmp/project-ui/node_modules/playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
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
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let saved;
    await page.route('https://fonts.googleapis.com/**', r => r.fulfill({
      body: ''
    }));
    await page.route('**/api/**', route => {
      const url = new URL(route.request().url());
      if (!url.pathname.startsWith('/api/')) return route.continue();
      let data = {
        success: true,
        data: []
      };
      if (url.pathname.endsWith('/stock/customers')) data.data = {
        rows: [{
          id: 1,
          customer_name: 'Anil Bhandari',
          mobile_number: '9876500103',
          city: 'Udaipur',
          project_code: 'PROJ-2026-1001'
        }],
        has_more: false
      };else if (url.pathname.endsWith('/stock/items')) data.data = [{
        id: 1,
        name: 'Solar Panel',
        item_code: 'SP-001'
      }];else if (url.pathname.endsWith('/history')) data.data = [{
        id: 1,
        edited_by_name: 'Aditya Sethi',
        edited_at: '2026-12-09T11:05:00Z',
        before: {
          quantity: 100
        },
        after: {
          quantity: 90
        },
        reason: 'Corrected receipt'
      }];else if (url.pathname.endsWith('/delete-preview')) data.data = {
        customer_name: 'Anil Bhandari',
        open_projects: 1,
        balance_due: 180000
      };
      if (route.request().method() === 'PUT') saved = route.request().postDataJSON();
      return route.fulfill({
        json: data
      });
    });
    await page.goto('http://127.0.0.1:4198/');
    await page.evaluate(async () => {
      const m = await import('/tests/fixtures/CustomerStockUi.jsx');
      m.mount();
    });
    for (const label of ['Stock IN', 'Stock OUT']) {
      await page.getByRole('button', {
        name: label,
        exact: true
      }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('combobox', {
        name: 'Customer / Site Name'
      }).fill('Anil');
      await page.getByRole('option', {
        name: 'Anil Bhandari - 9876500103 (Udaipur)'
      }).click();
      assert.equal(await dialog.locator('input[value="PROJ-2026-1001"]').count(), 1);
      await page.waitForTimeout(250);
      await page.screenshot({
        animations: 'disabled',
        path: `.tmp/customer-stock/${width}-${label.replaceAll(' ', '-')}.png`
      });
      await page.keyboard.press('Escape');
      checks++;
    }
    console.log(width, 'opening details');
    await page.getByRole('button', {
      name: 'Details',
      exact: true
    }).click();
    await page.getByText('Edit history', {
      exact: true
    }).waitFor();
    await page.waitForTimeout(300);
    await page.getByText(/Quantity: 100/).waitFor();
    await page.getByRole('button', {
      name: 'Close',
      exact: true
    }).click();
    checks++;
    console.log(width, 'opening edit');
    await page.getByRole('button', {
      name: 'Edit transaction',
      exact: true
    }).click();
    await page.getByLabel('Quantity', {
      exact: true
    }).fill('0');
    await page.waitForTimeout(250);
    await page.screenshot({
      animations: 'disabled',
      path: `.tmp/customer-stock/${width}-edit.png`
    });
    const overflow = await page.getByRole('dialog').evaluate(el => el.scrollWidth > el.clientWidth + 2);
    assert.equal(overflow, false, 'dialog overflow');
    await page.getByRole('button', {
      name: 'Save changes',
      exact: true
    }).click();
    assert.equal(Number(saved.quantity), 0);
    checks++;
    console.log(width, 'opening delete');
    await page.getByRole('button', {
      name: 'Delete customer',
      exact: true
    }).click();
    await page.getByText('This customer will move to the recycle bin for 30 days.').waitFor();
    await page.getByText(/1,80,000 due/).waitFor();
    assert.equal(await page.getByRole('dialog').locator('input').count(), 0);
    await page.waitForTimeout(250);
    await page.screenshot({
      animations: 'disabled',
      path: `.tmp/customer-stock/${width}-delete.png`
    });
    await page.getByRole('button', {
      name: 'Cancel',
      exact: true
    }).click();
    checks++;
    assert.deepEqual(errors, []);
    await page.close();
  }
  await browser.close();
  console.log({
    checks,
    result: 'PASS'
  });
})().catch(e => {
  console.error(e);
  process.exit(1);
});
