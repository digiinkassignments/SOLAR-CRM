const { chromium } = require('../.tmp/project-ui/node_modules/playwright');
const assert = require('node:assert/strict');
const at = (time) => `2026-12-05T${time}:00+05:30`;
const base = () => [
  {
    id: 'meeting-one',
    kind: 'meeting',
    title: 'Team planning',
    start: at('08:00'),
    end: at('09:00'),
    color: '#2563EB',
    status: 'scheduled',
    can_edit: true,
    version: 1,
    organizer_id: 1,
    organizer_name: 'Calendar QA',
    created_by_name: 'Calendar QA',
    updated_by_name: 'Calendar QA',
    reminder_minutes: 15,
    guests: [
      {
        guest_key: 'employee:1',
        kind: 'employee',
        ref_id: 1,
        user_id: 1,
        name: 'Calendar QA',
        email: 'qa@example.test',
      },
      {
        guest_key: 'employee:2',
        kind: 'employee',
        ref_id: 2,
        user_id: 2,
        name: 'Gautam',
        email: 'gautam@example.test',
      },
    ],
    delivery: [{ channel: 'email', state: 'failed', total: 1 }],
  },
  {
    id: 'followup:1',
    kind: 'followup',
    lead_id: 1,
    title: 'Follow-up Customer',
    start: at('15:00'),
    end: at('15:30'),
    status: 'Pending',
    note: 'Discuss proposal',
    created_by_name: 'Sales QA',
    can_complete: true,
    scheduled_at: Date.parse(at('15:00')),
  },
  {
    id: 'task:10',
    kind: 'task',
    source_id: 10,
    resource_id: 10,
    resource_type: 'project',
    title: 'Inspect inverter',
    start: at('13:00'),
    end: at('13:30'),
    status: 'Open',
    next_action: 'Inspect wiring',
    note: 'Check serial',
    created_by: 1,
  },
  ...[10, 11, 12].map((h) => ({
    id: 'extra' + h,
    kind: 'meeting',
    title: 'Planning ' + h,
    start: at(h + ':00'),
    end: at(h + ':30'),
    color: '#0891B2',
    status: 'scheduled',
    can_edit: true,
    version: 1,
    organizer_id: 1,
    guests: [],
    delivery: [],
  })),
];
async function mocks(page, role = 1) {
  const entries = base();
  const task = {
    id: 10,
    title: 'Inspect inverter',
    resource_type: 'project',
    resource_id: 10,
    assigned_to: 1,
    assigned_to_name: 'Calendar QA',
    created_by_name: 'Calendar QA',
    kind: 'Installation',
    priority: 'High',
    due_date: '2026-12-05',
    due_time: '13:00:00',
    status: 'Open',
    next_action: 'Inspect wiring',
    note: 'Check serial',
    version: 1,
    checklist: [],
    can_edit: true,
  };
  let createBody = null,
    retry = false;
  await page.route('**/api/**', async (r) => {
    const u = new URL(r.request().url());
    if (!u.pathname.startsWith('/api/')) return r.continue();
    const path = u.pathname,
      method = r.request().method();
    let body = { success: true, data: {} };
    if (path === '/api/enquiry') body.data = { fields: [] };
    else if (path === '/api/calendar/employees')
      body.data = [
        { id: 1, full_name: 'Calendar QA' },
        { id: 2, full_name: 'Gautam' },
      ];
    else if (path === '/api/calendar/schedule')
      body = {
        success: true,
        items: entries.filter(
          (e) =>
            e.status !== 'cancelled' &&
            e.start.slice(0, 10) >= u.searchParams.get('from') &&
            e.start.slice(0, 10) < u.searchParams.get('to')
        ),
        truncated: false,
      };
    else if (path === '/api/calendar/tasks/10') body.data = task;
    else if (path === '/api/calendar/tasks/10/checklist') {
      const b = r.request().postDataJSON();
      assert.equal(b.version, task.version);
      task.checklist = b.checklist;
      task.version++;
    } else if (path === '/api/field-work/tasks/10') {
      const b = r.request().postDataJSON();
      assert.equal(b.version, task.version);
      Object.assign(task, b, { version: task.version + 1 });
      entries.find((e) => e.id === 'task:10').status = task.status;
    } else if (path === '/api/calendar/guests')
      body.data = [{ kind: 'employee', id: 2, name: 'Gautam', email: 'gautam@example.test' }];
    else if (path === '/api/calendar/events' && method === 'POST') {
      createBody = r.request().postDataJSON();
      const e = {
        ...createBody,
        id: 'created-event',
        kind: 'meeting',
        can_edit: true,
        status: 'scheduled',
        version: 1,
        organizer_id: 1,
        organizer_name: 'Calendar QA',
        created_by_name: 'Calendar QA',
        updated_by_name: 'Calendar QA',
        guests: [
          { kind: 'employee', ref_id: 1, user_id: 1, name: 'Calendar QA', guest_key: 'employee:1' },
          ...createBody.guests.map((g) => ({
            ...g,
            ref_id: g.id,
            user_id: g.kind === 'employee' ? g.id : null,
            guest_key: g.kind + ':' + (g.id || g.email),
          })),
        ],
        delivery: [{ channel: 'email', state: 'queued', total: 2 }],
      };
      entries.push(e);
      body.data = e;
    } else if (/\/calendar\/events\//.test(path)) {
      const id = path.split('/')[4],
        event = entries.find((e) => e.id === id);
      if (path.endsWith('/cancel')) event.status = 'cancelled';
      else if (path.endsWith('/retry')) {
        retry = true;
        event.delivery = [{ channel: 'email', state: 'queued', total: 1 }];
      } else if (method === 'PUT') {
        Object.assign(event, r.request().postDataJSON());
        event.version++;
        body.data = event;
      } else body.data = { ...event, can_edit: role === 1 };
    } else if (path.endsWith('/followups/1/complete')) {
      const e = entries.find((e) => e.id === 'followup:1');
      e.status = 'Completed';
      e.can_complete = false;
    } else if (path === '/api/settings') body.data = { company_name: 'Solar QA' };
    else if (path.includes('notifications')) body.data = [];
    else if (path.includes('subscription'))
      body = { success: true, status: 'Active', data: { status: 'Active' } };
    return r.fulfill({ json: body });
  });
  return { entries, task, getCreate: () => createBody, getRetry: () => retry };
}
if (require.main === module) {
  (async () => {
    const b = await chromium.launch({
      executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      headless: true,
    });
    try {
      for (const width of process.env.CALENDAR_UI_WIDTHS
        ? process.env.CALENDAR_UI_WIDTHS.split(',').map(Number)
        : [390, 768, 1440]) {
        const p = await b.newPage({ viewport: { width, height: 1000 } });
        p.setDefaultTimeout(15000);
        const errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        const mock = await mocks(p);
        await p.goto('http://127.0.0.1:4181/enquire');
        await p.evaluate(async () => (await import('/tests/fixtures/CalendarUi.jsx')).mount());
        await p.getByRole('button', { name: 'Book 2026-12-05 08:00', exact: true }).waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await p.getByRole('button', { name: 'Book 2026-12-05 16:00', exact: true }).click();
        let form = p.getByRole('dialog');
        assert.equal(await form.getByLabel(/Start \(IST\)/).inputValue(), '2026-12-05T16:00');
        assert.equal(await form.getByLabel(/End \(IST\)/).inputValue(), '2026-12-05T17:00');
        await form.getByLabel(/^Title/).fill('New shared meeting');
        await form.getByLabel('Search name or email', { exact: true }).fill('Gautam');
        await form.getByRole('option', { name: /Gautam/ }).click();
        await form.getByRole('button', { name: 'Close meeting form' }).click();
        await p.getByRole('button', { name: 'Keep editing', exact: true }).click();
        await form
          .getByRole('button', { name: 'Book meeting', exact: true })
          .click()
          .catch(async (e) => {
            console.log(
              'After keep editing',
              await p.getByRole('dialog', { includeHidden: true }).allTextContents(),
              'Create',
              mock.getCreate(),
              'Errors',
              errors
            );
            throw e;
          });
        await p
          .getByRole('dialog')
          .getByText('Communication status', { exact: true })
          .waitFor()
          .catch(async (e) => {
            console.log(
              'Dialogs:',
              await p.getByRole('dialog').allTextContents(),
              'Create:',
              mock.getCreate(),
              'Errors:',
              errors
            );
            await p.screenshot({ path: '.tmp/calendar-form-failure.png' });
            throw e;
          });
        assert.equal(mock.getCreate().start, '2026-12-05T10:30:00.000Z');
        assert.equal(mock.getCreate().guests[0].id, 2);
        await p.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
        await p
          .getByRole('button', { name: /Team planning/ })
          .last()
          .click();
        await p.getByRole('button', { name: 'Retry failed emails', exact: true }).click();
        assert(mock.getRetry());
        await p.getByRole('button', { name: 'Edit meeting', exact: true }).click();
        form = p.getByRole('dialog');
        await form.getByLabel(/^Title/).fill('Updated meeting');
        await form.getByRole('button', { name: 'Save changes', exact: true }).click();
        await p.getByRole('button', { name: 'Cancel meeting', exact: true }).click();
        await p
          .getByRole('dialog')
          .last()
          .getByRole('button', { name: 'Confirm cancellation', exact: true })
          .click();
        await p.getByRole('dialog').waitFor({ state: 'hidden' });
        await p
          .getByRole('button', { name: /Follow-up Customer/ })
          .last()
          .click()
          .catch(async (e) => {
            console.log(
              'Body children',
              await p.evaluate(() =>
                Array.from(document.body.children).map((e) => [
                  e.tagName,
                  e.getAttribute('aria-hidden'),
                  e.inert,
                ])
              )
            );
            console.log(
              'Follow-up failure URL',
              p.url(),
              'Errors',
              errors,
              'Text',
              (await p.locator('body').innerText()).slice(-3000)
            );
            await p.screenshot({ path: '.tmp/calendar-followup-failure.png' });
            throw e;
          });
        await p.getByRole('button', { name: 'Mark completed', exact: true }).click();
        await p.getByRole('dialog').waitFor({ state: 'hidden' });
        assert.equal(mock.entries.find((e) => e.id === 'followup:1').status, 'Completed');
        await p.getByRole('button', { name: 'Week', exact: true }).click();
        await p
          .getByRole('button', { name: /Sat,? 5 Dec/ })
          .first()
          .click();
        assert.equal(
          await p.getByRole('button', { name: 'Day', exact: true }).getAttribute('aria-pressed'),
          'true'
        );
        await p.getByRole('button', { name: 'Month', exact: true }).click();
        await p
          .getByRole('button', { name: /\+\d+ more/ })
          .first()
          .click();
        assert.equal(
          await p.getByRole('button', { name: 'Day', exact: true }).getAttribute('aria-pressed'),
          'true'
        );
        await p.getByLabel('Show full day', { exact: true }).check();
        await p.getByRole('button', { name: 'Book 2026-12-05 00:00', exact: true }).waitFor();
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        await p.screenshot({ path: `.tmp/calendar-day-${width}.png`, fullPage: true });
        assert.deepEqual(errors, []);
        await p.close();
        console.log(
          'PASS calendar create/edit/cancel, guests, retries, completion, extended/full hours, week/month/day and layout ' +
            width
        );
      }
      const p = await b.newPage();
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await mocks(p);
      await p.goto('http://127.0.0.1:4181/enquire');
      await p.evaluate(async () =>
        (await import('/tests/fixtures/CalendarUi.jsx')).mount({ compact: true })
      );
      await p.getByRole('button', { name: 'Week', exact: true }).click();
      await p.getByRole('combobox', { name: 'Employee calendar', exact: true }).click();
      await p.getByRole('option', { name: 'Gautam', exact: true }).click();
      await p.getByRole('button', { name: 'Expand view', exact: true }).click();
      await p
        .getByTestId('calendar-route')
        .getByText('/calendar?date=2026-12-05&view=week&employee=2', { exact: true })
        .waitFor();
      await p.close();
      console.log('PASS compact Expand preserves date, view and employee');
      for (const [role, width] of [1, 2, 3, 4, 7, 8].flatMap((role) =>
        [390, 768, 1440].map((width) => [role, width])
      )) {
        const p = await b.newPage({ viewport: { width, height: 1000 } });
        const errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        const mocked = await mocks(p, role);
        await p.goto('http://127.0.0.1:4181/enquire');
        await p.evaluate(
          async (role) => (await import('/tests/fixtures/CalendarUi.jsx')).mountRoute(role),
          role
        );
        await p.getByRole('button', { name: 'Create event', exact: true }).waitFor();
        assert.equal(
          await p.getByRole('combobox', { name: 'Employee calendar', exact: true }).count(),
          role === 1 ? 1 : 0
        );
        assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        if (width === 390 && [1, 4].includes(role)) {
          await p
            .getByRole('button', { name: /Inspect inverter/ })
            .last()
            .click();
          await p.getByRole('button', { name: 'Open task workspace', exact: true }).click();
          await p.getByRole('button', { name: 'Add checklist item', exact: true }).click();
          await p.getByLabel('Checklist item 1', { exact: true }).fill('Verify serial');
          await p.getByLabel('Complete checklist item 1', { exact: true }).check();
          await p.getByRole('button', { name: 'Save checklist', exact: true }).click();
          await p.waitForFunction(() =>
            [...document.querySelectorAll('button')].some(
              (e) => e.textContent === 'Save checklist' && e.disabled
            )
          );
          assert.equal(mocked.task.checklist[0].done, true);
          await p.getByRole('button', { name: 'Update task outcome', exact: true }).click();
          const taskDialog = p.getByRole('dialog');
          await taskDialog.getByRole('combobox', { name: 'Outcome status', exact: true }).click();
          await p.getByRole('option', { name: 'Blocked', exact: true }).click();
          await taskDialog
            .getByLabel('Work outcome / blocker / rescheduling reason', { exact: true })
            .fill('Waiting for access');
          await taskDialog.getByRole('button', { name: 'Save', exact: true }).click();
          await p.getByText('Blocked', { exact: true }).waitFor();
          assert.equal(mocked.task.note, 'Waiting for access');
          assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        }
        assert.deepEqual(errors, []);
        await p.close();
        console.log('PASS full-page calendar route and role layout ' + role + ' / ' + width);
      }
    } finally {
      await b.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
module.exports = { mocks };
