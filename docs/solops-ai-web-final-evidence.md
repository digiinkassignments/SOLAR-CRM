# SolOps AI web and PWA evidence

18 December 2026. Local synthetic QA only. Flutter/native files, builds and emulators were not used. No GitHub push, VPS deployment, production migration or real-data provider disclosure was performed by this verification task.

## Latest coordinated web verification - 20 December 2026

Fresh local synthetic browser checks passed against the current source on Vite `127.0.0.1:4212`: AI panel **36**, session ordering **6**, evidence **28**, CSV/XLSX parsing **8**, customer/inventory import review **20**, artifact variants **26**, branding images **14**, full report download **8**, and speech-adapter lifecycle **33**. The actual StrictMode boot-loader regression also passed. These are separate overlapping suites, not a unique summed acceptance count. No Gemini, real records or real audio was used. Focused and historical browser runners blocked external browser networking and retained their existing assertions; in-memory wrappers changed only loopback ports.

The freshly built production frontend passed PWA browser checks at **320/390/430/768/1440**, all five role shells, emulated iPhone instructions/standalone navigation, and short-height login. The actual production worker passed manifest/icons, activation, public-only caching, API/privacy exclusion, offline navigation/reconnect and explicit update/reload. The initial build verified **12.68 seconds**. A subsequent upload-lifecycle lint correction was rebuilt successfully in **30.03 seconds**, retaining the existing chunk-size warning; the affected artifact **26**, branding **14** and evidence **28** browser checks passed again. The final worker/PWA evidence below uses that later build.

All **16 formerly inconclusive historical browser scripts** passed again on 20 December with their retained assertions: audit, lead cards, calculator, customer stock, login sessions, settings, stock, finance, late survey, manager, Meta leads, quotation form/generation/steps, report explorer and session security. Per-script exit status is recorded in `.tmp/solops-ai/legacy-dec20-results.json`; full outputs are `dec20-legacy-*.cjs.log`. These are targeted synthetic API/browser regressions. They do not turn the earlier, wider CRM browser matrix into a complete passing result or certify actual database operations.

Fresh representative screenshots: `.tmp/solops-ai/evidence-390.png`, `evidence-1440.png`, `branding-image-390.png`, `branding-image-1440.png`, `artifacts-download-390.png`, `artifacts-download-1440.png`. They show the actual browser UI using synthetic fixtures, not live customer records.

The fresh source lint run initially found five additional errors and three warnings in the three AI upload/download components compared with the stored source baseline. Their cleanup now captures the stable generation object, invalidates pending work immediately, hides disabled dialogs immediately and publishes preview/reset state through guarded microtasks. Object URLs retain cleanup/revocation and stale async results remain rejected. All three affected components now pass focused ESLint with **zero errors and warnings**; the unchanged AI Workspace also passes. The existing workspace loader retains its two documented set-state-in-effect findings. The final complete `src` lint run reports **791 errors and 59 warnings across 274 files**, matching the stored current-source count with **zero new normalized signatures**. It remains a failing whole-source lint gate, not a clean lint claim. No lint suppression was added and no unrelated lint debt was changed. Evidence: `lint-source-final-dec20.json`, `lint-final-dec20-delta.json`, `lint-upload-fixed-dec20.json`, `lint-focused-dec20.json` under `.tmp/solops-ai/`.

Evidence: `.tmp/solops-ai/web-dec20-results.json`, `dec20-solops-ai-*.cjs.log`, `pwa-dec20-browser.log`, `worker-dec20-recheck.log` and `build-dec20.log`; final post-correction build/worker/PWA logs are `build-web-final-dec20.log`, `worker-web-final-dec20.log`, `pwa-web-final-dec20.log`. The ten focused scripts all exited zero. Initial connection-refused attempts occurred before restarting the stopped localhost servers; they were rerun successfully and are not counted as passing runs. Physical iOS Safari, real microphone recognition and external delivery remain outside these synthetic browser results. Flutter/native remains untouched.

## Earlier coordinated web verification - 18 December 2026

These runs supersede older web build/UI counts below. They use local synthetic fixtures only, without Gemini or real audio. Existing localhost services were no longer listening; a new Vite server was started on `127.0.0.1:4212`. Connection-refused attempts before that startup are environmental failures, not product failures.

| Verification | Fresh result | Evidence |
|---|---|---|
| Responsive AI panel, confirmation, recovery, history, charts, unsupported-voice fallback | 36 passed at 360/768/1440 | `acceptance-panel-dec18.log` |
| Account/history/search ordering | 6 passed | `acceptance-session-dec18.log` |
| Evidence attachment UI | 28 passed | `acceptance-evidence-dec18.log` |
| CSV/XLSX attachment parsing | 8 passed | `acceptance-import-dec18.log` |
| Customer/inventory local import review | 20 passed | `acceptance-record-import-dec18.log` |
| Seven safe source artifact/download variants | 26 passed at 390/1440 | `acceptance-artifacts-dec18.log` |
| Private profile/logo and explicitly public campaign image UI | 14 passed at 390/1440 | `acceptance-branding-dec18.log` |
| Complete source report download | 8 passed at 390/1440 | `acceptance-report-dec18.log` |
| Synthetic speech adapter lifecycle | 33 passed at 320/768/1440 | `acceptance-voice-dec18.log` |
| Production web build | Passed in 10.65 seconds; existing chunk warnings | `acceptance-build-dec18-final.log` |
| Built production service worker | Passed manifest/icons, private API exclusion, public-only cache, offline navigation/reconnect and explicit update | `acceptance-worker-dec18-final.log` |
| Built PWA browser acceptance | Passed 320/390/430/768/1440 layouts, responsive forms/install guide, role shells, emulated iPhone instructions/standalone and short login | `acceptance-pwa-dec18-final.log` |

Logs are under `.tmp/solops-ai/`. The focused scripts were run against port 4212 using the existing `SOLOPS_AI_UI_ORIGIN` setting or an in-memory QA wrapper replacing only localhost ports; no assertion was removed or weakened. `solops-ai-ui.cjs` now applies its existing origin setting to its role and result fixture URLs too. Build command: `npm run build` in `solar_crm_frontend`. Worker command: `node scripts/pwa-worker-test.cjs`. PWA command: `PWA_QA_URL=http://127.0.0.1:4211 node scripts/pwa-ui.cjs` against the freshly built preview. Suites overlap and their numbers must not be summed as unique acceptance coverage.

A new actual AI defect was corrected in `Workspace.jsx`: a stopped or closed speech recognizer could deliver a late callback into the draft, including after an account change. Closing, stopping and identity cleanup now invalidate callback ownership and abort the recognizer. Late results are ignored, transcript text retains the 4,000-character limit, and microphone start failure clears listening state. The new `scripts/solops-ai-voice-ui.cjs` verifies Hindi/Hinglish and English adapter selection, no automatic send, permission denial, manual typing, close/reopen, stale-account rejection, failed constructor/start and responsive layout. It uses invented transcript strings and a browser speech adapter; physical microphone recognition quality and iOS Safari remain genuine device acceptance limits.

A separate source fix addresses the existing development StrictMode boot-overlay defect: the static HTML `#workspace-boot` is removed when React commits the loader, rather than waiting for an intermediate visibility state that StrictMode can batch away. React continues to control its existing loading state. `scripts/solops-ai-boot-ui.cjs` mounts the actual loader inside StrictMode, verifies removal of the static overlay and clicks the committed workspace. A counterfactual run (`SOLOPS_AI_BOOT_COUNTERFACTUAL=1`) restores the original visibility guard only in the intercepted browser module; it reproduces the committed page being occluded by the static overlay. No product source is reverted by that test. This does not bypass any authentication or business gate. The changed AI workspace passes focused ESLint with zero errors/warnings; the existing loader retains two pre-existing set-state-in-effect lint findings.

The targeted historical browser investigation completed all 16 cases. The final finance run passed admin and manager at 1440/1100/960/768/390, loan customer association, zero-interest EMI, disbursement payload, empty/error recovery, zero subsidy and invalid-credit rejection. The manager run passed all 14 navigation paths, operations tab, scoped dashboard link and 390/1024/1440 layout. These are real browser application/fixture runs with synthetic API responses, not live Gemini or database acceptance. See `acceptance-corrected-finance.log`, `acceptance-corrected-manager.log` and the browser baseline document. Evidence of actual source database execution remains a separate backend suite.

## Earlier current runs

| Command | Observed result | Boundary |
|---|---|---|
| `node scripts/solops-ai-ui.cjs` | 36 checks passed at 360/768/1440 | Real Chrome; mocked API/provider; rerun after the additional local artifact button |
| `node scripts/solops-ai-session-ui.cjs` | 6 checks passed | Late history response cannot cross tenant/account remount; stale search ordering; close/reopen; mocked API |
| `node scripts/solops-ai-evidence-ui.cjs` | 28 checks passed | Real multipart/photo validation/preview and authenticated evidence download UI; mocked server |
| `node scripts/solops-ai-attachment-ui.cjs` | 8 checks passed | Actual CSV/XLSX parser; mocked CRM API; no provider |
| `SOLOPS_AI_UI_ORIGIN=http://127.0.0.1:4212 node scripts/solops-ai-artifacts-ui.cjs` | 26 checks passed | Seven authenticated local download variants at 390/1440, exact routes/query parameters, readonly availability, denied download and no provider call |
| `SOLOPS_AI_UI_ORIGIN=http://127.0.0.1:4212 node scripts/solops-ai-full-report-ui.cjs` | 8 checks passed | Exact source query POST, missing-query/other-tool button suppression, authenticated download, denial, no provider |
| `node solar_crm_backend/tests/integration/solopsAiAuth.mysql.cjs` | 99 assertions passed | Real JWT, persisted sessions, original sessionGuard, subscription and AI access middleware, isolated MySQL database; no provider call |
| `SOLOPS_AI_UI_ORIGIN=http://127.0.0.1:4212 node scripts/solops-ai-real-http.cjs` | 10 additional browser assertions passed; combined fixture prints 101 | Real browser, HTTP/session/agent/source CRM/MySQL; deterministic synthetic provider, not Gemini |
| `node solar_crm_backend/tests/integration/solopsAiAttachments.mysql.cjs` | 34 checks passed | Actual HTTP/DB/filesystem; fixture-injected identity, separate from real-session test |
| `npm run build` in `solar_crm_frontend` | Passed in 11.70 s | Latest billing CSV and role-choice changes included; existing chunk-size warnings remain |
| `node scripts/pwa-worker-test.cjs` | Passed after that build | Actual production worker/cache/registration, manifest/icons, API/upload exclusion, offline navigation/privacy, reconnect, deferred explicit update and retained unsaved form |
| `PWA_QA_URL=http://127.0.0.1:4211 node scripts/pwa-ui.cjs` | Passed on the preceding 17.08 s build | Built production frontend served by Vite preview; mocked API; 320/390/430/768/1440, six CRM pages, mobile stock/quotation/invoice dialogs, install guide, five role shells, iPhone-emulated instructions/standalone navigation and short login viewport |

Counts describe different suites with overlapping assertions and must not be summed into unique acceptance coverage. Worker and PWA scripts print scenario-group completion rather than an individual assertion count; no invented count is assigned.

The actual HTTP browser journey starts with an incomplete lead request, displays source-required fields, accepts the user's next message, verifies that the preview has not saved anything, confirms the real operation, checks the exact persisted phone/record ID and execution audit, reads that lead, navigates using its real ID, checks 390px layout and reloads private persisted history. Current screenshots were regenerated. The fixture logs two missing legacy `solar_ai_knowledge` reads; the optional legacy knowledge lookup degrades without blocking the current confirmed source operation. This is recorded rather than treated as live Gemini evidence.

The real-session suite previously contained 45 assertions. Its 38 additional attachment assertions (including fixture configuration changes) exercise private general attachments: upload/list/download, exact synthetic bytes, no-store/nosniff, missing/revoked session, cross-tenant signed JWT, subscription removal, company suspension, read-only/action/module restrictions, changed role, inactive actor, source role restrictions and deleted destination denial. It uses source authentication/session persistence, not injected request identities. Sixteen further actual-session artifact assertions verify positive source customer CSV bytes and response privacy, role/session/tenant/report-subscription restrictions, invalid route/document IDs, positive administrator audit CSV with formula neutralization, and positive source full-report JSON with role/subscription/unsafe-field denial. The private-attachment suite separately covers record scoping, magic bytes, deduplication, rollback cleanup and concurrency.

## Fixes found by actual testing

The previous isolated attachment fixture invented a customer `is_deleted` column. The actual customer schema uses status-based deletion, so real-session customer uploads would fail. Only the AI attachment service was corrected: both its preflight read and locked transactional read now exclude `Archived`/`Deleted` customer statuses, matching existing customer services. Project deletion still uses the existing `is_deleted` flag. The real-schema session test uploads successfully and rejects a subsequently deleted customer download.

The local artifact toolbar downloads source customer CSV, survey documents, field files, report packs, billing/tax CSV and administrator audit CSV with optional date range. Legacy lead quotation/invoice PDF actions are deliberately excluded because those source generators use hard-coded GST and fallback branding outside current issued-document rules. It uses an authenticated blob request to fixed local AI artifact routes. Names/file bytes do not enter chat or Gemini. Existing source permissions remain authoritative; it does not mark an invoice issued or advance any status. This is a local UI action, separate from provider business-tool counts and from generic JSON table CSV export.

## Artifacts

Logs: `.tmp/solops-ai/web-final-{panel-after-artifact,session,evidence,import,auth-artifacts,attachments,artifacts-ui,build}.log`, `web-final-worker-current.log`, and `web-final-pwa-current.log`.

Screenshots: `.tmp/solops-ai/artifacts-download-390.png`, `artifacts-download-1440.png`, `full-report-download-390.png`, `full-report-download-1440.png`, `evidence-390.png`, `evidence-1440.png`, `attachment-390.png`, `verified-funnel-form.png`; PWA screenshots include `.tmp/pwa-stock-form-320.png`, `.tmp/pwa-quotation-form-390.png`, `.tmp/pwa-invoice-form-430.png`, `.tmp/pwa-iphone-install.png`, and `.tmp/pwa-login-short.png`.

## Remaining acceptance limits

All 16 formerly inconclusive scripts now have complete current-source passing evidence across targeted runs; see `solops-ai-browser-baseline.md` for the exact fixture corrections, genuine StrictMode boot fix and per-script boundaries. The earlier full CRM matrix also had 34 matching pre-AI stopping assertions, and that entire wider matrix has not been rerun green. Targeted passing cases do not waive unrelated historical failures. Existing business rules and permissions were retained.

The original long-running development Vite server on 4208 later stalled before rendering the whole application. Focused fixture runs had already passed; an independent dev server on 4212 passed the artifact tests. Both the existing production build and freshly rebuilt production PWA passed their browser suites. This is evidence against a reproduced production startup regression, not a claim that the development-server stall was fully diagnosed.

iPhone installation/standalone checks use Chrome with an iPhone user agent and `navigator.standalone` fixture, not an actual iOS Safari device. Device microphone recognition, spoken Hindi/English quality, operating-system installation prompts and real iPhone hardware behavior remain device acceptance items. No real voice audio or customer records were transmitted. These tests do not certify sustained production load or provider reliability; those are separate backend acceptance layers.





