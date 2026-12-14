# Announcement email workspace

Open Announcement in the company Admin or Manager sidebar. Leads and Customers have independent saved groups. Start with a template, choose All records / My records / saved groups, edit the HTML beside a sandboxed preview, review the recipient counts and queue the campaign. Group Send mail starts the same composer with that group selected.

Groups are manual categories, never automatic lead filters. Excel/CSV imports accept exactly Name and Email, up to 10,000 rows / 2 MB. Every row can be browsed in the group editor. Empty names and invalid addresses must be corrected; duplicate email addresses are normalised and removed. Updating/deleting groups does not rewrite an existing campaign snapshot. Templates are shared inside the tenant and campaign content is frozen separately.

Use Settings ? Your company email for the sender. No platform mailbox fallback exists. Enable and verify that SMTP connection before queueing. The queue sends one recipient per message, defaults to 10 attempts per minute per tenant, and allows Admins to set 1?60. No historical campaigns or audiences are seeded. Development QA uses a fake sender and sends no real email.

All Lead means all leads the actor may read: Manager-owned/team leads plus all Meta sources, preserving server access rules. My Lead means assigned directly to the actor. Customers use the active company customer directory. Actor roles are rechecked, changed/deleted CRM addresses and suppressed contacts are skipped again at dispatch. A reviewed-audience hash prevents sending to a changed dynamic audience without review. Campaign mutation/detail access is creator-scoped for Managers; Admins may inspect company campaigns.

Sending is idempotent, recipients are unique per campaign, and a MySQL named lock prevents concurrent workers double-sending a tenant. Interrupted or uncertain SMTP attempts are not retried automatically. Retry failed only requeues definite SMTP failures with no acceptance record; accepted, bounced and uncertain attempts are not replayed. Pause/cancel stops queued work; an already in-flight message may finish.

Each message contains a tenant-specific unguessable unsubscribe link and one-click headers. GET opens a confirmation page; POST suppresses the address across future announcements for that tenant. Hard bounces and complaints also suppress. Business invoices/security mail are unaffected by announcement preferences. Public tokens never expose contact addresses, and authenticated recipient lists omit tokens.

## Reporting

The report date is the send-attempt date in IST. Accepted, delivered, tracked opens, bounced, failed and uncertain are separate counts; opens/delivery are unique recipients and can overlap accepted. SMTP acceptance is not confirmed delivery or inbox placement. Open tracking is optional and approximate because image blocking, scanners and privacy proxies affect pixels.

Arbitrary SMTP mailboxes do not automatically provide delivery/bounce webhooks. Accepted/failed and optional pixel opens work with the saved company SMTP connection. Verified delivery/bounce events currently support SendGrid SMTP: enable its signed Event Webhook on the tenant URL `/api/announcements/public/sendgrid`, paste the provider verification public key in Reports ? Delivery tracking & sending limits, and select delivery/bounce/drop/complaint/unsubscribe events. SMTP custom arguments correlate the recipient token. Signatures, timestamp freshness, event IDs and recipient email are checked; duplicates are idempotent. Dropped events are failures, not hard bounces. Provider opens are recorded only for tracking-enabled campaigns.

Provider docs: https://www.twilio.com/docs/sendgrid/for-developers/tracking-events/getting-started-event-webhook-security-features and https://www.twilio.com/docs/sendgrid/for-developers/tracking-events/event

## Validation

Three unit tests cover import validation, unsafe HTML/header rejection and personalised rendering. Disposable MySQL/API checks cover 1,000-contact groups, optimistic edit revisions, audience scopes, snapshot idempotency/hash, simultaneous workers, acceptance/failure/uncertainty, unsubscribe, signed provider events and tenant isolation. Browser checks cover 1,000-row Excel import, all-page browsing, independent customer groups, composer review/queue, reports and recipient drill-down at desktop/mobile widths. Use `node scripts/announcements-ui.cjs` with fixture Vite at port 4198, and `RUN_ANNOUNCEMENT_MYSQL_QA=1 QA_ENV_PATH=<test-credentials> node tests/integration/announcements.mysql.cjs <backend-path>` against credentials permitted to create disposable QA schemas. Never run QA against populated business schemas.

## Ready-made dynamic templates

Five Lead templates and five Customer templates are provided as immutable built-ins, available to every tenant without seeding/deleting tenant-owned templates. Users may use them directly or save a customised copy. The selected built-in also supplies an internal campaign name.

`company_name`, `company_logo`, `company_email`, `company_phone`, `company_address`, `website` and `company_domain` resolve from the current tenant Settings and saved company sender. Missing website falls back only to the current tenant workspace URL. Missing recipient names render a neutral greeting, never a fabricated person. Preview uses the first eligible contact from the selected audience and the same server renderer as test/bulk email. It does not insert fake sample recipients.

The tenant logo is shown from its Settings URL in preview. A local saved logo is embedded as a CID attachment for actual delivery; Settings WebP logos are converted to a small PNG for email-client compatibility. Only files under the public company-logo upload folder are read, with size/type checks. External logo URLs are not fetched by the server. No SMTP credentials appear in the public branding data. Current Settings branding is resolved at delivery, so each tenant uses its own identity.
