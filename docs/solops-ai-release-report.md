# SolOps AI web CRM and PWA acceptance report

20 December 2026. Branch `feature/solops-ai-agent`. **Scoped local AI acceptance passed; owner-authorized guarded web/backend code release deployed to the VPS and pushed to GitHub. Real-data AI use remains unapproved.** Runtime commit `0b0d137`; 42 runtime source files deployed with source-drift checks and private rollback backup. Both Amprisia and Digiink HTTPS pages, 34 entry assets per tenant, manifest, service worker and unauthenticated AI 401 checks passed; PM2 backend online. No production database initialization or provider-policy changes were performed. Flutter/native was excluded and existing workspace changes preserved. See [deployment record](solops-ai-deployment-2026-12-20.md).

## Capability and operation coverage

The preserved registry contains **227 provider business capabilities (104 reads, 123 writes), three local-only import actions, and 230 internal business registrations**. Workflow, chart and pending-form helpers are separate. Every registered business capability has positive isolated source-operation evidence. That evidence includes HTTP/controller/service execution; it is not a claim that all writes were confirmed through live inference or that every role/state combination was exercised.

The 20 December static mounted-operation audit found **433 registrations / 432 distinct signatures**: 278 exact adapter routes, six reviewed shared-handler specializations, ten local action bridges, two local upload routes, 57 system/public routes, 41 manual security boundaries and 39 reviewed source limitations. There are no unreviewed adapter gaps. Route matching does not certify every optional parameter, and reviewed limitations are **not** implemented operations. See the [operation matrix](solops-ai-operation-coverage.md).

The final eight requested routes remain explicitly unsupported, with source evidence and safe alternatives in [eight operation decisions](solops-ai-eight-operation-dispositions.md):

- Employee-wide transfer: the source selects an unbounded changing lead cohort without exact-ID confirmation and atomic drift checks. Use reviewed explicit-ID assignment batches.
- Two master-option hard deletions: source historical-reference/race protections are insufficient. Use the existing source/status deactivation actions.
- Five background report-job routes: process-global job ownership and recovery/storage are not safely tenant-bound. Use existing authorized immediate private downloads.

These are existing source-service limitations, not external blockers. No unsafe adapter was added to inflate coverage. Other security-sensitive administration and unsupported source variants remain individually identified in the matrix.

## Live Gemini and actual business execution

Across recorded approved synthetic runs, **227/227 individual business-capability cases passed**. Read cases execute authorized data reads; write cases normally stop at explicit confirmation previews. Only 30 individual cases separately record strict exact-argument fidelity. The complete 227-schema batch passed compatibility previously; compatibility is not business execution. No new business schemas were added during this continuation.

The fresh coordinated eight-module run on 20 December passed customer, project, invoice, quotation, inventory, loan, purchase order and survey, with **42 explicit persisted-field assertions after actual confirmed source writes**. All eight case records passed and the fixture reached its final 228-assertion PASS marker; evidence: `.tmp/solops-ai/live-eight-dec20.log` and `eight-modules-dec20.json`. Inventory cannot infer a reference type, loan bank names retain their exact supplied values, and earlier draft values remain intact. Provider 429/503 retries are bounded and reuse the request ID; uncertain writes are never automatically replayed.

Fresh 20 December live dependent verification: **3/3 passed**, with real isolated source reads and approved synthetic data:

- July/August Won-lead sales: exact customer-name filter, dates and persisted totals (1200 / 1700), with an actual verified chart. Two invalid chart calls were rejected before Gemini corrected its arguments; no chart data was invented.
- Delayed project: actual lookup followed by project detail and responsible employee association; no completion or reassignment.
- Pending payment: exact customer, real explicit confirmation, unsent reminder link, unchanged paid amount and replay protection; no external message.

Fresh 20 December live dependent lead workflow also passed: a synthetic lead was created, assigned to employee 3, and given exactly one follow-up through three actual explicit confirmations. Persisted local lead ID 1998, assignment and follow-up count were read back. The fixture reached its final 237-assertion PASS marker. These IDs are disposable QA evidence, not production records (`live-lead-workflow-dec20.log`, `live-workflow-final.json`).

The same run passed **28 dependent source assertions** (67 total fast-path assertions including fixture/base checks). These overlap other tests and must not be added as unique acceptance cases. Evidence: `.tmp/solops-ai/live-dependent-dec20.log`, `dependent-workflows-live.json`, and [dependent source report](solops-ai-dependent-source-acceptance.md).

## Changes verified

- Inventory/loan conversational value grounding, missing-field collection and exact-value retention.
- Exact run-to-action association prevents an unrelated completed action in the same timestamp second from blocking a safe read retry. Legacy/uncertain actions remain conservative. This uses existing payload JSON, not a schema migration.
- Compact authorized report-field directory stays within disclosure bounds and excludes SQL/sample values. Existing dataset/field metadata disclosure was separately approved.
- Chart paths support exact result-root and existing data-relative paths, rejecting ambiguous/missing arrays and nonnumeric data.
- Strict argument-validation errors name bounded safe unsupported field identifiers and allowed fields. Invalid schema keywords are still rejected, with no silent argument dropping; secret/injected keys and supplied values are excluded from feedback.
- Bulk-import notifications use the request tenant database. Duplicate import/phone-edit updates recognize their server-owned leased connection, avoid recursive pool acquisition, and keep schema preparation outside the outer transaction. An injected post-update audit failure rolled the actual lead update back; pool ownership and tenant notification arguments also have focused regressions.
- Warranty updates convert MySQL Date objects to their existing local calendar date, retaining the original string handling and server-generated certificate rules.
- Invoice SQL placeholder mismatch and malformed GST-reason handling were corrected without changing optional-reason or tax-policy business rules.
- Signup wrong-attempt persistence preserves its existing expiry atomically across supported Redis command variants, without resetting the attempt limit or verification window.
- Announcement worker releases only its own named lock and always returns its pooled connection, including unlock failure.
- Three AI attachment components now invalidate requests and clean up previews using stable lifecycle ownership; all affected browser checks and focused lint pass.
- Web speech callbacks are invalidated on close/stop/account change; delayed callbacks cannot edit another draft. Typing fallback and transcript limits remain enforced. The boot overlay is removed when React owns loading, including Strict Mode replay.

Current handover training/demo/payment rules, manual and automatic subsidy stages, issued-document locks, FIFO and financial calculations are preserved. Stale fixture contracts were reconciled to those rules rather than restoring retired workflows or weakening assertions.

## Coordinated test evidence

Counts below are separate, overlapping suites. Do not sum them as unique coverage. The initial PowerShell live-suite wrappers returned status 1 while expected negative-case source errors were redirected to stderr; those wrapper statuses are not claimed as green process evidence. The case assertions and final PASS markers are recorded separately. The final source/API log also retains an existing background report-export timer warning after its disposable pool closes; the 257 assertions and actual Node exit code are successful. Background jobs remain explicitly unsupported. The final local runner (`scripts/solops-ai-run-local.cjs`) captures the actual Node child exit code and a separate status JSON, without treating expected stderr output as a fixture failure.

| Layer | Result | Evidence date / boundary |
|---|---|---|
| Complete backend top-level tests | 686 total; 686 passed; 0 failed; 0 skipped | 20 December, `backend-final-frozen-dec20.log`; 11.442 seconds, isolated local Redis enabled |
| Focused report/chart/strict-feedback checks | 7 passed | 20 December; included in the full unit run |
| Live eight-module conversations | 8/8 passed; 42 persisted-field assertions | 20 December; actual confirmed source writes |
| Live create/assign/follow-up | Passed; three actual confirmed operations | 20 December; exact IDs, assignment and follow-up verified |
| Live dependent workflows | 3 passed | 20 December; actual synthetic source services |
| Coordinated AI source API, dependent flows and performance | 257 assertions passed; actual Node exit 0 | 20 December, `api-frozen-final-dec20.status.json` |
| Existing CRM MySQL regressions | 27/27 suites; 720 heterogeneous checks/groups | All fresh on 20 December; [Database regression report](solops-ai-existing-mysql-regression.md) |
| Real sessions, disclosure, private attachments, source image processing | 116 passed | 20 December, `auth-release-final-dec20.log`; actual isolated HTTP/DB/filesystem |
| Persistence and same-second retry protection | 58 passed | 20 December, `persistence-release-final-dec20.log`; actual isolated DB |
| Concurrent action/workflow security | 13 passed | 20 December, `concurrency-release-final-dec20.log`; actual isolated DB locks |
| General private attachments | 34 passed | 20 December, `attachments-release-final-dec20.log`; actual isolated DB/filesystem |
| Controlled nine-table initialization | 8 passed | 20 December, `initialization-release-final-dec20.log`; disposable QA only |
| Inventory extension | 34 passed | 20 December, `inventory-release-final-dec20.log`; actual source/FIFO/roles |
| Production web build | Passed, 30.03 seconds | 20 December; existing bundle-size warning |
| Built service worker | Passed | 20 December: manifest/icons, public-only cache, private API/upload exclusion, offline/reconnect, explicit update |
| Responsive AI browser | All 10 focused scripts passed | 20 December: panel36, history6, evidence28, parsing8, imports20, artifacts26, branding14, full report8, voice33, plus actual boot regression |
| Formerly inconclusive browser cases | All 16 targeted legacy scripts passed | 20 December; not the entire historical CRM browser matrix |
| Responsive built PWA | Passed | Final 20 December build: five widths, five role shells, iPhone emulation, standalone and short login |
| Frontend source lint | 791 errors / 59 warnings, pre-existing normalized signatures | 20 December; zero new normalized findings; changed upload components and AI Workspace clean |

The Redis opt-in tests were also executed rather than left skipped. The first isolated run found a genuine runtime-compatibility defect: failed OTP attempts used `SET ... KEEPTTL`, unsupported by the installed Redis 3.0.504, so the attempt counter did not persist. The Lua script now atomically reads the existing positive TTL and writes with `PX` for that same duration, failing closed on invalid expiry. The original five-attempt lockout and expiry remain unchanged. Strengthened assertions verify exactly five persisted attempts and no expiry extension/removal. Targeted signup tests: **12/12 passed**; the final complete backend run with this isolated Redis: **686/686 passed, no skips**. No real emails or signup provisioning were used. The earlier failed run is retained as diagnostic evidence, not credited as passing.

## Remaining review and release gates

Production readiness is **not approved**. The targeted local AI, regression, source-execution, browser and PWA suites listed here passed. Whole-source frontend lint still has documented pre-existing debt, and the entire older browser matrix is not claimed green; the 16 requested inconclusive cases and all observed AI-introduced findings were resolved. The eight unsafe source operations remain deliberately unavailable to AI, with alternatives documented above. These are recorded limitations, not hidden passing results.

Before production provider use, an authorized review must cover account tier/terms, retention/logging, region, privacy notices and permitted business-data disclosure. Synthetic/schema approval does not authorize real customer transmission; production disclosure remains fail-closed. Physical iOS/microphone recognition quality and real email/WhatsApp delivery are not certified by synthetic adapter/local transport checks. Local performance is not a production-load SLO. Fresh source-handler measurements with pool limit eight and no provider RPC were: 40 normal reads with AI disabled (p50 15.49 / p95 24.21 ms), 40 with AI enabled but idle (14.34 / 21.13 ms), and 20 normal reads concurrent with 20 AI source reads (295.26 / 323.92 ms; max 324.86 ms), zero errors. These measurements use fixture authentication; the separate 116-check suite covers real sessions. No production capacity or provider latency guarantee is inferred.

Rollout requires a verified staging backup and an explicitly reviewed additive initialization of **nine tenant-local AI tables**, staging role/session/plan/privacy checks, then separate release authorization. No destructive business migration is required. Existing conversation/execution history must survive rollback, and uncertain actions must not be replayed. See [rollout procedure](solops-ai-rollout.md).

Machine-readable consolidated results: [final acceptance JSON](solops-ai-final-acceptance.json).

Current detailed evidence: [capability matrix](solops-ai-coverage.md), [operation matrix](solops-ai-operation-coverage.md), [backend investigation](solops-ai-backend-regression-investigation.md), [web evidence](solops-ai-web-final-evidence.md). Representative current screenshots: [mobile AI panel](../.tmp/solops-ai/panel-360.png), [desktop AI panel](../.tmp/solops-ai/panel-1440.png), [mobile evidence](../.tmp/solops-ai/evidence-390.png), [desktop evidence](../.tmp/solops-ai/evidence-1440.png). Screenshots use local synthetic fixtures.

Earlier reports are retained separately in [historical reports](solops-ai-release-history.md); their old totals do not override this report.
