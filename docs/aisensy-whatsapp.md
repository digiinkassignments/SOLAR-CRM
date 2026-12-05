# AiSensy WhatsApp automation

## Configure
Company Admin: Settings > Integrations > AiSensy WhatsApp.
1. Paste the correct project API Campaign key (Developer > API Campaign Key). It is encrypted with tenant-specific authenticated context; responses never return it. Leave blank to retain it.
2. For welcome, enter the exact live API campaign name `Amprisia_Lead_Welcome` and parameter field `name`. Enable only the automations whose campaigns are live and templates approved.
3. Survey confirmation parameters: name,survey_date,survey_time,site_address. Reminder: name,survey_time,site_address. Map fields to the exact template order; change mappings when the client changes templates. Address comes from the lead address.
4. Select one thank-you trigger: lead converted to an active customer, OR each invoice payment recorded. It does not trigger for manual/bulk-imported customers, opening balances, loans, refunds or credited payments. Available fields: name,survey_date,survey_time,site_address,customer_code,amount.
5. Set reminder hour (IST, default 08:00). Confirm collected WhatsApp opt-in, exclude opted-out numbers, then enable and save.
6. Send a real test only to an agreed recipient. Accepted is provider API acceptance, not delivery. Verify delivery in AiSensy campaign history.

## Runtime and boundaries
Separate background worker runs every 30 seconds; no provider calls in lead/customer save paths. Bounded queue drains five messages per tenant per sweep. Existing unconfigured tenants make no provider requests. Meta Ads/direct Cloud API settings are unchanged; the disabled CRM AI assistant remains disabled.

Every save resets future-event cursors and cancels queued messages under previous settings. Historical welcome/conversion/payment batches are not sent. Existing upcoming surveys on the current day can receive reminders after the configured IST hour. Reminders skip past/cancelled/rescheduled surveys. Scheduling/rescheduling confirmations deduplicate by current survey ID/date/time. Disabled mappings are not replayed retroactively.

Jobs are durably claimed before external sending. Unknown/time-out/interrupted attempts are not automatically retried because AiSensy does not document a request idempotency key; check provider history first. Test request IDs prevent duplicate sends on a repeated HTTP request. Explicitly rejected/missing-field jobs are visible as failed/skipped. No delivery webhook or incoming opt-out synchronization is claimed; the Admin maintains exclusions. Already submitted messages cannot be recalled. Bulk-created future leads are included only after the business confirms their opt-in.

Official API contract: https://wiki.aisensy.com/en/articles/11501889-api-reference-docs
Fixed HTTPS endpoint; exact campaign name, country-code destination, ordered templateParams. No arbitrary provider URLs or tokens in logs.

## Verification
9 focused unit/lead-workspace checks; 18 disposable MySQL HTTP/queue checks using a mocked provider; Playwright at 390px and 1440px; production Vite build. No live client messages or production business records are used in QA. Legacy integrations.test.js has an existing session-auth fixture mismatch (401 vs 400); it is not counted as passing.
