# CRM loading, deletion and VPS audit ? 4 December 2026

## Confirmed findings and fixes

1. A root Suspense boundary replaced the entire routed CRM with the text ?Opening workspace?? whenever a page chunk suspended. Four role layouts now keep their sidebar/header mounted while their page content loads. Initial loading has a progress indicator and a slower-connection message. A route download is bounded to 20 seconds; failed downloads show an explicit Reload page action. Navigating to another page clears the error state.
2. Global Vite/error handlers forcibly reloaded the browser on module download failures, potentially repeating reloads and interrupting forms. Removed those forced reloads. Route and optional AI boundaries handle errors separately. The PWA Update now action remains explicit.
3. The screenshot lead LD000021 in Digiink had four crm_followup_mail_jobs plus its owned activity/assignment/outbox rows; no business/survey/document blockers were returned. Follow-up jobs were missing from the lead-owned cleanup set, causing a false 409 deletion block. They now clean up in the existing deletion transaction. Real business relationships remain protected. The mail worker already checks whether a lead exists/is active before sending.
4. Delete UI now runs an authorized read-only linked-record check before enabling deletion, shows the lead code/name and irreversible-action warning, displays blockers with counts, and keeps errors inside the dialog. It supports Keep lead, recheck on error and opening the lead's related records. It does not silently delete or archive a blocked lead.

## Isolation and verification

- AI remains a separate on-demand bundle and makes no assistant request until opened. Its dependency or provider errors do not reload the CRM.
- Production build passed. A slow route and an intentionally failed JS download retained the CRM shell; the failed download did not reload the page, displayed recovery and allowed navigation back to Leads.
- Delete UI and the existing AI workflows passed at 390, 768 and 1440 pixels, including blocked and successful mocked deletion.
- 68 disposable MySQL integration checks passed: direct save/retry, role boundaries, deleting a QA lead with reminder jobs, cleanup and retaining real business-linked records. No production lead was deleted for testing, and no external message was sent.
- Full backend unit run: 288 checks, 262 passed, 11 skipped, 15 failed. Repeated the same suite against the previous GitHub HEAD in an isolated source copy: identical totals and failing cases, no new failures from this change. These failures remain unresolved; they are not all proven production defects and must be triaged before describing the entire CRM as fully clean.

## VPS cleanup verification

All eight PM2 apps were online, RAM available was about 1 GB and the two tenant domains plus digiinksolutions.com returned 200. The previous cleanup moved 42 unused temporary deployment directories from RAM-backed /tmp to /var/backups/solar-crm/tmp-release-archive-1796403999. They remain archived there. Live apps, databases and client uploads were not targeted by that cleanup. Current rollback backup: /var/backups/solar-crm/audit-fix-1796404971. Source hashes and live asset references were checked after deployment.

## Existing failing checks requiring follow-up

- AMC API isolates tenant catalogs, restricts editing and detects concurrent updates
- conversion uses saved profile and opening plant size after authorization
- out-of-scope customer cannot be read or converted
- existing project is reused and missing capacity does not create a project
- Manager categories retain team access while My Customers narrows to self
- GST rule validation accepts only known types and explicit booleans
- field forms enforce real readings, evidence checklists, dates, serial uniqueness and safe drafts
- field HTTP lifecycle persists drafts, deduplicates evidence, gates submission/review and rolls back failed log writes
- tenant admin configuration, Google deduplication, Meta signatures and WhatsApp dispatch use mocked providers
- payment retry returns the first receipt without charging twice
- overpayment is rejected before inserting a receipt
- balance update failure rolls back instead of leaving a partial receipt
- manager lead lists, calendar, birthday, details and team follow-ups exclude creator/self bypass
- quote create/edit/duplicate and invoice conversion preserve tax and SQL bindings
- frontend and backend use the same arithmetic implementation

These include mocked API/permission expectations and a real frontend/backend tax-helper mismatch (backend supports a no-tax mode while frontend helper rejects it). No tax calculation or financial policy was changed during this targeted loading/deletion fix. Review this separately with its quotation/invoice regression cases.
