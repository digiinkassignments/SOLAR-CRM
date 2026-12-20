# Existing CRM isolated MySQL regression - 20 December 2026

All **27 non-AI MySQL integration suites passed on 20 December 2026** across serialized isolated runs. The 14 suites previously recorded on 18 December were rerun after the shared lead/import fixes and all passed. No suite remains unexecuted or quarantined in this matrix. The final changed import path has actual database/rollback evidence. This is not one atomic command executing all 27; coordinated backend/API results are reported separately.

Suite-reported totals contain **720 checks or scenario groups**, with different granularity and overlapping coverage. Billing-tax reports prints one completed group containing many assertions. Do not present 720 as unique assertions or add it to AI/unit/browser totals.

| Suite | Recorded checks/groups | Evidence date | Result |
|---|---:|---|---|
| Tenant SMTP/mail | 29 | 2026-12-20 | Passed |
| Meta lead integration | 17 | 2026-12-20 | Passed |
| FIFO stock | 41 | 2026-12-20 | Passed |
| Project stages | 38 | 2026-12-20 | Passed |
| Handover and manual subsidy stages | 10 | 2026-12-20 | Passed |
| Subsidy synchronization | 18 | 2026-12-20 | Passed |
| Calculator | 50 | 2026-12-20 | Passed |
| Manager conversion | 16 | 2026-12-20 | Passed |
| Manager customer visibility | 27 | 2026-12-20 | Passed |
| Announcements | 37 | 2026-12-20 | Passed |
| Legacy solar chatbot, mocked provider | 22 | 2026-12-20 | Passed |
| Stock reference/customer fields | 52 | 2026-12-20 | Passed |
| Manager Meta lead/customer visibility | 38 | 2026-12-20 | Passed |
| Legacy CRM assistant, mocked provider | 90 | 2026-12-20 | Passed |
| Quotation/subsidy lifecycle | 21 | 2026-12-20 | Passed |
| Application Manager project workspace | 15 | 2026-12-20 | Passed |
| Customer/stock corrections and retention | 37 | 2026-12-20 | Passed |
| Customer collection ledger | 18 | 2026-12-20 | Passed |
| AiSensy automation, mocked delivery | 44 | 2026-12-20 | Passed |
| Billing tax reports | 1 | 2026-12-20 | Passed |
| Customer-type GST policy | 6 | 2026-12-20 | Passed |
| Duplicates/imports/merge/concurrency | 28 | 2026-12-20 | Passed |
| GST import/opening/invoice ledger | 4 | 2026-12-20 | Passed |
| Invoice billing/GST | 16 | 2026-12-20 | Passed |
| Lead lifecycle/activity | 18 | 2026-12-20 | Passed |
| Quotation GST/equipment/issue | 13 | 2026-12-20 | Passed |
| Report builder/API | 14 | 2026-12-20 | Passed |

Machine-readable matrix: [27-suite evidence index](solops-ai-existing-mysql-matrix.json). Each row names its local log. Failed diagnostic attempts were not credited as passing executions.

## Isolation and portability

All fixture data is synthetic. Actual suite connections use loopback MySQL `127.0.0.1:3317`, disposable QA schemas and synthetic credentials. The eight legacy harnesses use unique `qa_solops_nonai_<timestamp>_<index>` schemas containing table definitions only from the empty tracked-DDL template. No tenant records were copied. Older self-creating fixtures retain their existing `qa_*` names. Exact newly created databases are dropped in finally blocks.

The local preloader guards both `mysql2/promise` and raw `mysql2` factories. Raw module-load default/master pools requesting non-QA databases are redirected to an unavailable QA-only placeholder; fixture operations use their explicit synthetic DB. External fetch, HTTP and socket connections are blocked, including unexpected SMTP/TLS. Existing provider doubles capture delivery. AiSensy passed 44 checks with mocked delivery, not real WhatsApp delivery.

Linux paths/shared GST database identifiers are adapted in memory. Synthetic identities, current schema preparation and actual source prerequisites replace old shared-database assumptions. No production initialization, real records, provider disclosure, Flutter change, push or deployment was used.

## Genuine defects fixed

1. **Tenant notification:** `leadController.bulkImport` now passes `req.db` as the fourth `notifyBulkImport` argument; the helper previously defaulted to the global DB. The actual integration verifies three import notifications in the request tenant; a controller test verifies exact A/B database identity.
2. **Duplicate edit/import recursion and rollback:** a duplicate-phone lease exposes `getConnection()` returning itself. `leadModel.updateLead` treated it as a pool and recursed. A server-only `isTransactionLease` marker preserves the owning duplicate transaction. Timeline initialization runs on the real pool before locks, and skips leases so CREATE/ALTER cannot implicitly commit. An actual SQL trigger fails the audit after UPDATE: the import reports one failed row and the stored name remains unchanged. Four focused tests cover ordinary begin/commit/rollback/release, lease non-recursion/ownership, no DDL on a lease and exact tenant notification identity.
3. **Warranty date round-trip:** `warrantyModel.cleanDate` handles MySQL Date objects through existing local-calendar `subsidyRules.dateOnly`. Previously repeat save attempted `Thu Dec 04` as SQL DATE and returned 500. String handling is preserved. Date, ISO/string, invalid Date and null are tested; actual Application Manager create/update/read-back passes.
4. **Announcement worker lock** (18 December): release only the acquired named lock with `RELEASE_LOCK(?)`, and always return the connection even when unlock fails. Actual announcements passed 37 checks; a focused worker test verifies acquired/unacquired/unlock-failure behavior.

## Current contracts retained by fixture corrections

- Handover Completed still requires training, app demo and full payment. [Approved project-stage rules](project-stages.md) do not add final inspection as another gate. Each missing gate is rejected, then Completed saves before a final-check form exists; later update and tracker sync are tested. Authorized manual subsidy stages remain supported through the dedicated stage API; generic unsupported stage properties are rejected.
- Manager customer reads are company-wide; mutation scope is preserved. Fresh account/role validation rejects stale tokens with 401. Valid synthetic Finance/Engineer/Manager identities test actual 403/404 denials, rather than spoofing another account's role.
- Issued invoice due dates remain locked (409). Partial credit correction is rejected, retaining invoice balance 500. Opening balance 100 less one successful concurrent receipt of 80 leaves 20. Reports correctly total **520**, replacing 420 which assumed an unsupported 100 partial credit. Refund due remains 250. No financial formula changed.
- Residential quotation GST remains the existing per-document choice; legacy CA flags do not block a no-GST quotation. Explicit quotation GST on/off persists. Residential invoices retain their separate CA gate. Actual wattage/count/capacity and saved confirmation are supplied before issue. Locked issued GST/type and audit rollback are still tested. Oversized/invalid optional reasons remain rejected; blank reasons are not made mandatory.
- Warranty certificates are server-generated and retained. Tests verify retention and editable AMC payment status, rather than accepting a forged certificate number.
- Lead archive uses existing bulk archive and remains restorable. Current DELETE/permanent-delete operates on active records; source no longer enforces the old typed-ID requirement. This matrix does **not** certify typed-ID confirmation absent from source. AI confirmation is a separate layer.
- Customer recycle is soft retention: duplicate links remain available for restore; expiry marks Deleted and removes its recycle entry while retaining linked history. Tests do not claim physical personal-data erasure. Deletion audit excludes private duplicate-reason text. Retention rules were not changed for a passing test.
- Reopening uses Change status; discussion/follow-up is logged separately. Existing contradiction, authorization, exact follow-up, linked-account merge and phone protections remain asserted.

The legacy lead-phase harness now exits nonzero when any named case fails; previously it could print failures and exit zero. All 18 current cases pass with zero failed cases. No failure was hidden by that correction.
