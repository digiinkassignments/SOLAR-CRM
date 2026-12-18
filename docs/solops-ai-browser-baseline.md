# SolOps AI browser baseline comparison

17 December 2026. Local synthetic/mock QA only; no GitHub push, deployment or release acceptance is implied.

## Comparable environment

Re-ran each of the 50 previously failing or timed-out browser scripts against pre-AI HEAD `946371a52be793e232124fc085b66deb67f6f32c` on local Vite port 4199. The earlier current implementation run used port 4198. Both use the same current script files, mock API responses, installed dependencies, Chrome, three concurrent workers and a 45-second per-script cap. The same test fixtures were copied into the disposable baseline because those local fixture files are not in the archived source. All `release-reports` outputs are redirected into `.tmp` before execution. Browser external requests are blocked; baseline Vite has no production API/upload proxy.

The initial archived checkout was missing 34 tracked frontend files. That invalid batch was stopped, the missing files restored from HEAD only inside the disposable baseline, and all 50 scripts restarted. The comparison below uses only the corrected batch. Integrity comparison checked all 273 tracked frontend source files against the archive, ignoring CRLF/LF conversion, with zero content mismatches.

## Observed outcomes

Baseline cases completed: 50 of 50. Outcomes: {'timeout': 20, 'failed': 30}.

- Same failed assertion on baseline: **34**.
- Different stopping point; inconclusive: **7**.
- Both exceed bounded run; inconclusive: **9**.

Matching a stopping assertion is evidence that the particular assertion failure predates the AI change. Two timeouts or different stopping points are inconclusive; they are not proof of equivalent behavior. No failure is treated as passing acceptance. Standalone fixture mounting/navigation races, app boot overlays, old control labels and missing mocked responses remain test-harness/application acceptance gates. No product code or existing test was changed to force a pass.

| Script | Current | Baseline | Classification | Current stopping point | Baseline stopping point |
|---|---|---|---|---|---|
| admin-charts-ui.cjs | failed | timeout | Same failed assertion on baseline | waiting for getByRole('link', { name: 'Download QR', exact: true }) to be visible | waiting for getByRole('link', { name: 'Download QR', exact: true }) to be visible |
| aisensy-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('tab', { name: 'AiSensy WhatsApp', exact: true }) | waiting for getByRole('tab', { name: 'AiSensy WhatsApp', exact: true }) |
| amc-ui-smoke.cjs | failed | timeout | Same failed assertion on baseline | waiting for getByRole('tab', { name: 'Customer Handover', exact: true }) | waiting for getByRole('tab', { name: 'Customer Handover', exact: true }) |
| application-project-buttons.cjs | failed | timeout | Same failed assertion on baseline | waiting for getByRole('button', { name: 'Edit details', exact: true }) | waiting for getByRole('button', { name: 'Edit details', exact: true }) |
| assistant-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('button', { name: 'Open CRM AI assistant' }) | waiting for getByRole('button', { name: 'Open CRM AI assistant' }) |
| audit-ui.cjs | timeout | failed | Different stopping point; inconclusive | No final assertion before process cap | Fixture import: execution context destroyed during navigation |
| black-text-preview.cjs | failed | failed | Same failed assertion on baseline | waiting for getByText('User Management Directory', { exact: true }) | waiting for getByText('User Management Directory', { exact: true }) |
| bold-lead-cards-ui.cjs | failed | timeout | Different stopping point; inconclusive | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:  1 !== 0      at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\bold-lead-cards-ui.cjs:2:3308 {   generatedMessage: true,   code: 'ERR_ASSERTION',   actual: 1,   expe | waiting for getByText('New lead registered.', { exact: true }) to be visible |
| calculator-ui.cjs | timeout | failed | Different stopping point; inconclusive | waiting for getByRole('button', { name: 'Save calculation', exact: true }) | Fixture import failed |
| common-followups-ui.cjs | failed | failed | Same failed assertion on baseline | Expected mocked API response not observed | Expected mocked API response not observed |
| common-leads-ui.cjs | failed | failed | Same failed assertion on baseline | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:  1 !== 0      at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\common-leads-ui.cjs:2:2526 {   generatedMessage: true,   code: 'ERR_ASSERTION',   actual: 1,   expecte | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:  1 !== 0      at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\common-leads-ui.cjs:2:2526 {   generatedMessage: true,   code: 'ERR_ASSERTION',   actual: 1,   expecte |
| compact-leads-ui.cjs | failed | failed | Same failed assertion on baseline | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:  1 !== 0      at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\compact-leads-ui.cjs:2:2526 {   generatedMessage: true,   code: 'ERR_ASSERTION',   actual: 1,   expect | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:  1 !== 0      at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\compact-leads-ui.cjs:2:2526 {   generatedMessage: true,   code: 'ERR_ASSERTION',   actual: 1,   expect |
| company-enquiry-ui.cjs | timeout | failed | Same failed assertion on baseline | waiting for getByRole('link', { name: 'Download QR', exact: true }) to be visible | waiting for getByRole('link', { name: 'Download QR', exact: true }) to be visible |
| customer-delete-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('button', { name: 'Delete Test Customer', exact: true }).visible() | waiting for getByRole('button', { name: 'Delete Test Customer', exact: true }).visible() |
| customer-directory-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('heading', { name: 'Customer directory' }) to be visible | waiting for getByRole('heading', { name: 'Customer directory' }) to be visible |
| customer-money-ui.cjs | timeout | timeout | Same failed assertion on baseline | waiting for getByRole('button', { name: 'Add customer', exact: true }).first() | waiting for getByRole('button', { name: 'Add customer', exact: true }).first() |
| customer-stock-ui.cjs | failed | failed | Different stopping point; inconclusive | waiting for getByRole('dialog').getByRole('combobox', { name: 'Customer / Site Name' }) | Fixture import: execution context destroyed during navigation |
| customer-ui-smoke.cjs | failed | timeout | Same failed assertion on baseline | waiting for getByRole('button', { name: 'Open customer', exact: true }).first() to be visible | waiting for getByRole('button', { name: 'Open customer', exact: true }).first() to be visible |
| field-ui-smoke.cjs | timeout | timeout | Same failed assertion on baseline | waiting for getByRole('button', { name: 'Add field record', exact: true }) | waiting for getByRole('button', { name: 'Add field record', exact: true }) |
| finance-ui-smoke.cjs | timeout | timeout | Both exceed bounded run; inconclusive | waiting for getByRole('button', { name: 'Subsidy card view' }) | waiting for getByRole('button', { name: 'Open file', exact: true }).first() to be visible |
| gst-phase2-ui.cjs | failed | timeout | Same failed assertion on baseline | waiting for getByRole('button', { name: /Generate Official Proposal/ }).last() | waiting for getByRole('button', { name: /Generate Official Proposal/ }).last() |
| gst-phase4-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('heading', { name: 'BILL OF SUPPLY', exact: true }) to be visible | waiting for getByRole('heading', { name: 'BILL OF SUPPLY', exact: true }) to be visible |
| gst-rules-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByLabel('Reason for this rule change') | waiting for getByLabel('Reason for this rule change') |
| late-survey-ui.cjs | timeout | timeout | Both exceed bounded run; inconclusive | No final assertion before process cap | Fixture import: execution context destroyed during navigation |
| lead-delete-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('button', { name: 'Actions for QA Delete Lead', exact: true }) | waiting for getByRole('button', { name: 'Actions for QA Delete Lead', exact: true }) |
| lead-sidebar-ui.cjs | failed | failed | Same failed assertion on baseline | Expected browser condition not observed | Expected browser condition not observed |
| login-sessions-ui.cjs | timeout | failed | Different stopping point; inconclusive | waiting for getByRole('button', { name: 'Details & map', exact: true }) | waiting for getByRole('dialog').locator('.leaflet-container') to be visible |
| manager-conversion-ui.cjs | failed | timeout | Same failed assertion on baseline | waiting for getByRole('button', { name: 'Convert to project', exact: true }).visible().first() to be visible | waiting for getByRole('button', { name: 'Convert to project', exact: true }).visible().first() to be visible |
| manager-ui-smoke.cjs | timeout | timeout | Both exceed bounded run; inconclusive | waiting for getByRole('tab', { name: 'Team operations', exact: true }) | AssertionError [ERR_ASSERTION]: /manager/invoices main rendered     at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\manager-ui-smoke.cjs:4:428     at runNextTicks (node:internal/process/task_queues:65:5)     at process.processImmediat |
| meta-leads-ui.cjs | timeout | timeout | Both exceed bounded run; inconclusive | No final assertion before process cap | waiting for getByRole('button', { name: 'Meta Ads Leads', exact: true }) |
| project-ui-smoke.cjs | timeout | timeout | Same failed assertion on baseline | waiting for getByRole('button', { name: 'New project', exact: true }) | waiting for getByRole('button', { name: 'New project', exact: true }) |
| pwa-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for locator('main') to be visible | waiting for locator('main') to be visible |
| quotation-form-ui.cjs | timeout | timeout | Both exceed bounded run; inconclusive | No final assertion before process cap | No final assertion before process cap |
| quotation-generate-ui.cjs | timeout | timeout | Both exceed bounded run; inconclusive | No final assertion before process cap | No final assertion before process cap |
| quotation-no-gates-ui.cjs | failed | failed | Same failed assertion on baseline | Fixture import failed | Fixture import failed |
| quotation-steps-ui.cjs | timeout | timeout | Both exceed bounded run; inconclusive | No final assertion before process cap | No final assertion before process cap |
| recent-leads-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('link', { name: 'Download QR', exact: true }) to be visible | waiting for getByRole('link', { name: 'Download QR', exact: true }) to be visible |
| reference-leads-ui.cjs | failed | failed | Same failed assertion on baseline | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:  1 !== 0      at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\reference-leads-ui.cjs:2:2526 {   generatedMessage: true,   code: 'ERR_ASSERTION',   actual: 1,   expe | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:  1 !== 0      at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\reference-leads-ui.cjs:2:2526 {   generatedMessage: true,   code: 'ERR_ASSERTION',   actual: 1,   expe |
| report-explorer-ui.cjs | timeout | timeout | Both exceed bounded run; inconclusive | No final assertion before process cap | No final assertion before process cap |
| reports-ui-smoke.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('heading', { name: 'Reports & analytics', exact: true }) to be visible | waiting for getByRole('heading', { name: 'Reports & analytics', exact: true }) to be visible |
| route-recovery-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for locator('.crm-shell') to be visible | waiting for locator('.crm-shell') to be visible |
| session-security-ui.cjs | timeout | timeout | Both exceed bounded run; inconclusive | No final assertion before process cap | Fixture import: execution context destroyed during navigation |
| settings-ui.cjs | failed | failed | Different stopping point; inconclusive | waiting for getByRole('tab', { name: 'Integrations', exact: true }) | Fixture import failed |
| solar-chatbot-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('heading', { name: 'Solar AI Chatbot', exact: true }) to be visible | waiting for getByRole('heading', { name: 'Solar AI Chatbot', exact: true }) to be visible |
| stock-ui.cjs | timeout | failed | Different stopping point; inconclusive | No final assertion before process cap | Fixture import failed |
| survey-booking-ui.cjs | failed | timeout | Same failed assertion on baseline | waiting for locator('button').filter({ has: locator('svg path[d^="M12 8"]') }).first() | waiting for locator('button').filter({ has: locator('svg path[d^="M12 8"]') }).first() |
| undo-conversation-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('button', { name: 'Actions for QA Undo Lead', exact: true }) to be visible | waiting for getByRole('button', { name: 'Actions for QA Undo Lead', exact: true }) to be visible |
| users-branding-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByText('User 0', { exact: true }) to be visible | waiting for getByText('User 0', { exact: true }) to be visible |
| workspace-boot-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for locator('#workspace-boot') to be visible | waiting for locator('#workspace-boot') to be visible |
| workspace-loader-ui.cjs | failed | failed | Same failed assertion on baseline | waiting for getByRole('status', { name: 'Loading your workspace' }) to be visible | waiting for getByRole('status', { name: 'Loading your workspace' }) to be visible |

## Source lint comparison

To avoid counting generated `.tmp` bundles as product source, ran the same `eslint src --format json` against current and complete baseline. Current: **791 errors, 59 warnings** across 270 files. Baseline: **793 errors, 60 warnings** across 263 files. Normalized per-file, rule, first message line and severity signatures show **zero introduced issues**; replacement of the old AICopilotModal removed two errors and one warning. All seven new SolopsAi source files report zero errors and warnings. Source lint still fails and this comparison does not waive it. The older repository-wide 4,637 count includes generated/temporary files and is not the equivalent source-only measure.

Evidence: `.tmp/solops-ai/frontend-browser-baseline.json`, `frontend-browser-comparison.json`, per-script `baseline-browser-*.log`, `browser-baseline-source-integrity.json`, `lint-source-comparison.json` and both `lint-source-*.json`. Existing 36 passing scripts were not rerun in this failure-focused baseline batch. See [generated artifact review](solops-ai-artifact-review.md) for the preserved 25 tracked files.


## Browser through actual authenticated HTTP and CRM persistence

`node scripts/solops-ai-real-http.cjs` passed **10 browser assertions** (55 total assertions including the reused 45 auth/disclosure assertions). These totals overlap the standalone auth suite and must not be added twice. The script compiles the existing isolated auth fixture in memory without editing it, uses actual persisted login sessions, actual sessionGuard/AI routes/lead handlers and a disposable local MySQL database. UI assets are relayed from local Vite 4198; API requests go directly to the actual local Express server. No browser API response is mocked. As in the reused auth fixture, tenant selection and master entitlement lookup are isolated test adapters, and the token/session is minted by the fixture rather than by the login screen. The conversational model is a **deterministic synthetic provider stub**, so this is not live Gemini inference acceptance.

The browser requests a lead without details, displays actual required fields, supplies details in a later message, receives a confirmation preview without a database write, confirms once, and verifies the real persisted lead ID/mobile and execution audit. It retrieves the record through the actual read tool, clicks its navigation action and checks that the destination uses the real ID. It also checks persisted conversation history, the 390px layout and absence of browser runtime errors. The underlying destination CRM screen is not mounted by this focused fixture; the verified navigation assertion concerns the actual generated route.

External browser requests, Node HTTP and provider fetches are blocked. The synthetic provider disclosure scope is validated against the actual persisted QA actor and isolated local database; no production policy approval flag is enabled. The missing optional legacy `solar_ai_knowledge` table emits a caught diagnostic in this disposable fixture; it does not cause an assertion failure.

Evidence: `.tmp/solops-ai/browser-real-http-final.log`, `browser-real-http.json`, `real-http-required-fields.png`, `real-http-confirmation.png`, `real-http-result-1440.png` and `real-http-result-390.png`. The mobile screenshot was visually inspected. This does not replace full production-app navigation, live-model or device acceptance.


## Paired follow-up of all 16 inconclusive cases

Each case was rerun on both current and corrected baseline using two workers and the same 45-second process cap. No timeout limit was increased. Process-tree cleanup can add wall-clock overhead after the execution cap. These paired runs do not replace the original matrix above.

- Both capped without equivalent final proof: **10**.
- Same assertion reproduced: **4**.
- Different fixture/navigation stop; inconclusive: **1**.
- Current rerun passes; no current-only failure: **1**.

| Script | Current rerun | Baseline rerun | Observed classification | Current stopping point | Baseline stopping point |
|---|---|---|---|---|---|
| audit-ui.cjs | timeout | timeout | Both capped without equivalent final proof | No final assertion before process cap | No final assertion before process cap |
| bold-lead-cards-ui.cjs | timeout | failed | Same assertion reproduced | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:  1 !== 0      at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\bold-lead-cards-ui.cjs:2:3308 {   generatedMessage: true,   code: 'ERR_ASSERTION',   actual: 1,   expe | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:  1 !== 0      at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\bold-lead-cards-ui.cjs:2:3308 {   generatedMessage: true,   code: 'ERR_ASSERTION',   actual: 1,   expe |
| calculator-ui.cjs | timeout | timeout | Same assertion reproduced | waiting for getByRole('button', { name: 'Save calculation', exact: true }) | waiting for getByRole('button', { name: 'Save calculation', exact: true }) |
| customer-stock-ui.cjs | failed | failed | Same assertion reproduced | waiting for getByRole('dialog').getByRole('combobox', { name: 'Customer / Site Name' }) | waiting for getByRole('dialog').getByRole('combobox', { name: 'Customer / Site Name' }) |
| login-sessions-ui.cjs | timeout | timeout | Both capped without equivalent final proof | waiting for getByRole('button', { name: 'Details & map', exact: true }) | waiting for getByRole('dialog').locator('.leaflet-container') to be visible |
| settings-ui.cjs | failed | failed | Different fixture/navigation stop; inconclusive | waiting for getByRole('tab', { name: 'Integrations', exact: true }) | Fixture import failed |
| stock-ui.cjs | timeout | timeout | Both capped without equivalent final proof | No final assertion before process cap | No final assertion before process cap |
| finance-ui-smoke.cjs | timeout | timeout | Same assertion reproduced | waiting for getByRole('button', { name: 'Subsidy card view' }) | waiting for getByRole('button', { name: 'Subsidy card view' }) |
| late-survey-ui.cjs | timeout | timeout | Both capped without equivalent final proof | No final assertion before process cap | No final assertion before process cap |
| manager-ui-smoke.cjs | timeout | timeout | Both capped without equivalent final proof | waiting for getByRole('tab', { name: 'Team operations', exact: true }) | AssertionError [ERR_ASSERTION]: /manager/team main rendered     at C:\Users\Toshak Sharma\Saas Softwares\Solar CRM SaaS\scripts\manager-ui-smoke.cjs:4:428     at runNextTicks (node:internal/process/task_queues:65:5)     at process.processImmediate (n |
| meta-leads-ui.cjs | timeout | timeout | Both capped without equivalent final proof | No final assertion before process cap | No final assertion before process cap |
| quotation-form-ui.cjs | timeout | timeout | Both capped without equivalent final proof | No final assertion before process cap | No final assertion before process cap |
| quotation-generate-ui.cjs | timeout | timeout | Both capped without equivalent final proof | No final assertion before process cap | No final assertion before process cap |
| quotation-steps-ui.cjs | timeout | timeout | Both capped without equivalent final proof | No final assertion before process cap | No final assertion before process cap |
| report-explorer-ui.cjs | timeout | timeout | Both capped without equivalent final proof | No final assertion before process cap | No final assertion before process cap |
| session-security-ui.cjs | passed | timeout | Current rerun passes; no current-only failure | No final assertion before process cap | No final assertion before process cap |

The calculator and stock customer-control failures now reproduce the same disabled/missing controls on both versions. The lead-card case reproduces the same `1 !== 0` assertion. Login/settings cases vary between fixture import, map/control availability and navigation; they remain unresolved harness/application gates. Audit/stock scripts can hit the cap before a final assertion. The quotation scripts span multiple roles/customer types/viewports; partial `PASS` logs are not complete passes. Session-security passed its complete current rerun while its baseline was capped. No paired case showed baseline passing while current failed.

For the still-capped cases, the precise reason for exceeding the overall limit is not established by stdout alone; they are explicitly **unclassified**, rather than labelled pre-existing product defects. Resolving those requires isolated phase-level fixtures/traces. Source files/tests were not modified to silence the failures. Evidence: `.tmp/solops-ai/browser-inconclusive-rerun-comparison.json`, `browser-paired-reruns.json`, `browser-timeout-paired-reruns.json` and corresponding per-case logs.
