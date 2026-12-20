# Historical SolOps AI verification reports

Superseded development evidence retained verbatim. Current status is in [release report](solops-ai-release-report.md). Old counts and failures below are historical, not current acceptance.

# SolOps AI implementation and verification report

18 December 2026. Local branch `feature/solops-ai-agent`. **Incomplete acceptance. Earlier guarded code was deployed; the current continuation is local only. No new push, deployment, production migration or real-data provider enablement is authorized.**

## Current consolidated status ? 18 December 2026

**Acceptance remains incomplete. Do not deploy or enable real-data provider use.** Current totals supersede the historical runs below.

- **227 provider business capabilities; 3 local-only import registrations; 230 internal registrations.** Workflow, chart and pending-form orchestration helpers are separate.
- Every registered business capability has positive isolated local source-operation evidence. This includes direct HTTP/controller/service tests; it does not mean every write was executed by live inference or every role/state permutation passed. See the per-tool audit for evidence boundaries.
- **227/227 individual live Gemini cases passed across runs**, using approved synthetic data. Read cases retrieve data; write cases produce confirmation previews. Only **30** cases separately record strict exact-argument fidelity. The complete current 227-schema batch also passed compatibility; compatibility is not business execution.
- Mounted operation audit: **433 registrations**: 278 exact tool routes, 6 reviewed shared-handler specializations, 10 local action bridges, 2 local uploads, 57 system/public routes, 41 manual security boundaries, 31 reviewed source limitations, **8 remaining implementation gaps**. Method/path coverage does not certify every optional parameter. Local bridge presence is distinct from successful execution of each export variant.
- Fresh coordinated local API: **227 assertions passed**. Real-session/auth/disclosure/private attachment and image-source suite: **116 passed**. Fresh AI unit suite: **302 passed, 0 failed**. These suites overlap; do not sum them into unique acceptance cases.
- Fresh complete backend unit run: **648 tests; 623 passed, 14 failed, 11 skipped**. The 14 failure names match the previously established baseline categories (customer/manager scope, GST, field work, receipts and tax arithmetic). Full CRM regression acceptance is therefore not green.
- Fresh production web build passed (15.22 seconds); existing chunk-size warnings remain. Production worker checks passed: manifest/icons, activation, public-only caching, private API exclusion, offline navigation/reconnect and explicit update. Local branding UI: **14 checks passed** at 390/1440; safe artifact UI: **26** checks. Previous broader browser baseline has 16 inconclusive cases, so no complete browser regression pass is claimed.
- Latest coordinated live eight-module conversations: **5 passed; inventory and loan failed semantic expectations; survey blocked by HTTP 429**. Prior targeted runs passed those three independently, but do not override the latest failures. Inventory produced a preview before the test's final details; loan persisted ?Synthetic Bank? rather than the supplied ?QA Synthetic Bank?. These are open conversational acceptance failures, not successful coverage.

### Changes and findings in this continuation

Local image uploads now use bounded `node:http` loopback transport preserving the authenticated tenant Host. The actual source image processors passed profile, company logo and explicitly public campaign-image tests. Uploaded bytes and stored filenames are not sent to Gemini. Legacy lead quotation/invoice PDF downloads were removed from AI actions because their source uses hard-coded GST/fallback branding outside current issued-document rules; original CRM screens were left unchanged.

All 49 previously unreviewed remaining registrations now have source review or local action mapping. Eight remain explicitly unimplemented: employee-wide lead transfer, two master-option DELETE routes, and five background report-job routes. Report jobs require tenant-safe ownership beyond their existing user-ID-only lookup. Source limitations and safe alternatives remain documented individually; they are not silently credited as implemented.

### Remaining release gates

Resolve the two latest conversational failures and complete the coordinated multi-module/dependent workflow matrix; implement or explicitly accept the eight remaining gaps; resolve/investigate the 14 baseline failures and 16 inconclusive browser cases; finish current final responsive/PWA acceptance. Physical iOS/voice and real email/WhatsApp delivery have not been certified. Local performance evidence is not a production-load SLO. Production provider disclosure policy, staging backup and additive nine-table initialization remain review gates. Synthetic-data approval does not authorize real customer transmission. Flutter remains untouched and outside scope. No push, VPS deployment or production migration was performed.

Detailed coverage: [tool matrix](solops-ai-coverage.md), [operation matrix](solops-ai-operation-coverage.md). Historical evidence below is retained for traceability and must not override the current status.

## Web/PWA scope

Per owner instruction on 18 December 2026, this work targets the web frontend, responsive installed PWA and backend only. Leave Flutter/native code unchanged; do not revert previous work or run further native builds/tests. Native acceptance is excluded from this release. See [PWA scope](iphone-pwa.md). Historical native evidence below is retained for traceability only.

## Latest local continuation evidence ? 18 December 2026

The current registry contains **197 provider business tools and one local-only import action (198 internal entries)**, plus the workflow/form helpers. The older counts below describe previous runs and are not current registry totals. Full endpoint and per-tool acceptance reconciliation remains unfinished.

- Actual isolated local HTTP/business suite: **178 assertions passed**, including the ten finance capabilities, persisted receipt amount, draft revision conflicts and source rejection of invalid ratio settings. This suite uses synthetic records; it does not certify every role/state permutation.
- Approved individual live Gemini communication cases: **11/11 passed**; finance cases: **10/10 passed**. Source reads execute; write cases stop at exact confirmation and are cancelled. These are separate from successful actual write execution. No real customer data, uploaded evidence or real external delivery was used.
- Focused business/finance tests: **21 passed**. New loan-lookup tests verify that missing IDs wait for form validation rather than querying undefined parameters, and that complete lookups use fixed association columns.
- Browser checks against mocked API/provider: **6 session/history ordering**, **36 panel checks at 360/768/1440**, and **28 evidence UI checks** passed. They are distinct suites, not a single full CRM end-to-end run.
- Security/disclosure tests: **207 passed**. Private attachment integration: **34 HTTP/DB/filesystem checks passed** with fixture-injected identity (not real-session acceptance). Additive initialization: **8 checks passed**, including concurrency, history retention and fail-closed behavior. These suites overlap in coverage; counts are not combined into a unique acceptance total.
- Production web build passed (exit 0); existing chunk-size warnings remain.

A live template-preview failure exposed missing date arguments in its source snapshot read. Fixed the registered internal snapshot arguments and reran all eleven communication cases successfully. The invoice QA fixture now uses explicit UTF-8 and the actual administrator GST acknowledgement service; production GST gates were preserved.

Still required: individual live verification of the sixteen business additions, full remaining-endpoint review, coordinated major-module workflows, complete role/tenant/session coverage of the new attachment service, broader regression/performance/provider reliability acceptance, and a reconciled current per-tool report. No production-readiness claim is made. Flutter/native remains excluded and untouched in this continuation.

## Historical verified implementation (previous runs)

The registry now has **160 provider business tools plus one local-only import action (161 internal entries)**. Approved schema compatibility includes the workflow and new pending-form helpers. 155 business tools have individual live inference evidence across separate original/retry/addition runs; write cases stop at confirmation. Actual business writes are tested separately through existing local HTTP handlers. This is not a coordinated production acceptance run.

This continuation adds seven project/survey, ten field/service and six procurement/report capabilities, followed by five grouped workspace capabilities. The actual HTTP suite passed 132 base assertions, and 133 with the optional five-tool live block. The four draft-retention regression assertions now pass in the current 133-check run. A prior emulator-loaded run timed out before reaching them; uncertainty was reported without replay. Focused current unit/contract/security/disclosure tests: **188 passed, zero failed**.

Live multi-turn customer, project, quotation, inventory, loan, purchase-order, survey and invoice cases have individual successful actual-save/read-back evidence across runs. Earlier invoice/name-omission and loan/draft-retention failures are retained in logs. The latest coordinated eight-module run passed customer, project, invoice, inventory and purchase order (5/8); quotation and survey hit provider 429, and loan failed exact persisted-bank fidelity. The separate isolated loan retry passed. This mixed result is not coordinated acceptance. The new helper merges only validated own-draft fields, cancellation invalidates the preview, and all writes still require a fresh explicit confirmation.

Secure web evidence uploads and native photo/document uploads reuse existing private survey/field-work services; file bytes are never sent to Gemini. Actual upload authorization, invalid bytes, ownership, submitted-state and deduplication checks passed. Web evidence UI: 14 checks at 390/1440 pixels. Native photo source analysis passed. Android system PDF/image selection is implemented without a dependency or permission change, with an 8 MB bounded background reader. Four widget safety tests pass (selection, cancellation, session change, invalid bytes). Further native work is excluded by the current owner instruction.

The previously blocked eight operations now pass with actual prerequisite fixtures. Controlled local SMTP/WhatsApp adapters captured dispatch; this does not certify external delivery. Tests exposed and fixed quotation email's missing recipient schema, its undefined database reference after SMTP acceptance, and nonexistent stock alerts returning success.

Global web/native assistant, private history, dynamic required/custom fields, verified charts/results, explicit bound write confirmation, persisted workflows, role/tenant/session controls and uncertainty protection are implemented. A report-page context mismatch (`rows/limit` versus the actual `records/pageSize` contract) was corrected during the current continuation.

Latest master-data source run: **156 local HTTP assertions passed**, including actual create/edit/deactivate, dropdown resolution, version conflicts and company branding persistence. Missing database branding columns now reject preparation rather than silently reporting success. All five master live attempts were blocked by provider connection errors (503); no alternate model or fabricated result was used.

## Verification layers ? do not sum overlapping counts

| Layer | Result | Scope |
|---|---|---|
| Current schema compatibility | 160 business declarations + workflow + pending-form passed | Metadata compatibility only |
| Original live per-tool inference | 111 individually passed across initial/retry runs | Initial 94 + all 17 paced retries; data or unconfirmed previews |
| Added tools individual live inference | All 44 additions passed across recorded runs | 16 prior edits/inventory, 17 project/field, 6 procurement/report, 5 workspace; reads or unconfirmed previews |
| Expanded actual business execution | 120 positive operations | Actual handlers, synthetic fixtures, controlled local communication adapters |
| Inventory extension | 34 checks; seven tools positive | Actual handlers/FIFO/paging/roles/negative validations |
| Focused unit/contract/security/disclosure | 188 passed | Fresh current-source run |
| Actual API, projects, field work, procurement, reports and evidence | 156 current local assertions passed | Overlapping runs; includes draft retention, cancellation, scoped directory and all five quotation review variants |
| Actual session authentication | 45 passed in fresh rerun | Real sessionGuard/JWT/session persistence; password login also observed separately in native admin runtime |
| Persistence integration | 54 passed | Real local DB, mocked provider/business transport |
| Concurrent action/workflow security | 13 passed | Real local DB locks/ownership/state |
| Initialization | 8 passed | Concurrent/idempotent/history/index/advisory-lock/fail-closed checks |
| Live dependent workflow | Passed; persisted synthetic lead #993, assigned to employee 3, one follow-up | Actual three confirmed source operations; created IDs verified in DB |
| Real browser/backend journey | 10 new browser checks passed | Actual HTTP/session/business DB; deterministic provider, not live Gemini; overlaps 45 auth checks |
| PWA service-worker privacy/update | Passed | Actual worker/cache tests: no CRM API/upload caching; explicit update activation |
| Web evidence upload UI | 14 passed at 390/1440px | Real multipart, mocked source API, no provider |
| Spreadsheet attachment browser | 8 passed at 390/1440px | Real CSV/XLSX parsing, mocked CRM API; no Gemini |
| Focused responsive browser suite | 36 passed | Mocked APIs |
| Broad browser suite | 36 pass / 33 fail / 17 timeout initially | See baseline report; not a green full suite |
| Split quotation/report browser cases | 41 pass / one timeout across 42 paired executions | Same assertions split into bounded cases; baseline/current overlap |
| Source-only frontend lint | Current 791 errors/59 warnings; baseline 793/60 | No introduced normalized lint signatures; existing debt remains |
| Web production build | Passed | Existing chunk-size warning remains |
| Native analysis/build | Fresh debug APK built/installed; full mobile suite 72 passed | Latest PDF-capable source compiled; historical evidence; further native work excluded |
| Native runtime | Partial actual runtime evidence | Boot recovered; actual synthetic password login, admin navbar panel and authenticated expandable lead table observed. Historical partial evidence only; native acceptance excluded |

Detailed per-tool evidence: [coverage](solops-ai-coverage.md), [JSON audit](solops-ai-tool-audit.json), [positive operations](solops-ai-positive-operations.md), [inventory](solops-ai-inventory-extension.md), [authentication/disclosure](solops-ai-auth-disclosure.md), [browser baseline](solops-ai-browser-baseline.md), [native runtime](solops-ai-native-runtime.md).

## Remaining acceptance gates

The entire CRM is wider than this registry. The regenerated [427-registration operation audit](solops-ai-operation-coverage.md) maps all 161 internal actions and records **146 safe endpoint registrations still missing**, down from the original 205 backlog. Two explicit local upload routes are separately credited. Endpoint matches do not certify every parameter or state. Remaining master/settings/lifecycle/export/collection/integration operations are still implementation work, not external blockers. Coordinated web/PWA major-module workflows, exhaustive role/state permutations and performance acceptance remain incomplete.

The latest broad backend run has 528 tests: 503 passed, 14 failed and 11 skipped. The 14 failing test names match the previously documented baseline set. Existing DB-suite and browser baseline issues remain documented; that broader DB/browser matrix has not been fully rerun in this continuation. No broad unrelated business-rule changes were made to force old tests to pass. Full regression acceptance remains open.

Production Gemini transmission now fails closed until an external-provider data policy is reviewed and recorded. Synthetic approval is not real-data approval. Contact/free-text/document minimization is implemented but is not anonymization. Account billing tier, applicable terms, logging/retention, region and customer notices require authorized review. Do not populate approval variables as a test workaround.

## Migration and artifacts

Eight additive tables now have a controlled staging initializer. Normal production requests verify preinitialized tables instead of unexpectedly issuing DDL. See [rollout](solops-ai-rollout.md). No production initialization was performed. Preserve conversation/execution audit on rollback; uncertain writes must never be replayed automatically.

All 25 regenerated tracked GST artifacts were inspected and remain preserved: [artifact decisions](solops-ai-artifact-review.md). No blanket restore/staging was performed because their prior dirty state was not captured.

Actual-browser synthetic screenshots: `.tmp/solops-ai/real-http-required-fields.png`, `real-http-confirmation.png`, `real-http-result-1440.png`, `real-http-result-390.png`. Generated QA records, logs, screenshots and build artifacts stay local.
