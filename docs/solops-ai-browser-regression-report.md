# SolOps AI browser regression report

Local run: 17 December 2026. This report records observed executions, not baseline equivalence or production readiness.

## Scope and isolation

Executed **86 existing browser scripts** selected for localhost navigation and mocked API routes. Chrome ran headless against local Vite at `127.0.0.1:4198`, with three concurrent scripts and a **45-second cap per script**. External browser requests were blocked through an unavailable local proxy; no real accounts, production APIs or `.env` were used. Existing tests and product source were not modified. One stdin-driven role-dashboard script was excluded for separate harness review; scripts lacking localhost/mocked-route markers and live scripts were not selected.

## Results

- Passed: **36 scripts**.
- Failed assertions or locator checks: **33 scripts**.
- Exceeded the local 45-second cap: **17 scripts**.
- Counts are script executions, not individual assertions or all responsive cases. A timeout can include earlier passing cases.
- Three optional-origin scripts were rerun after correcting the QA wrapper argument vector. Final counts use those reruns; none passed after correction.
- The earlier Stock FIFO UI timeout **did not reproduce**: `stock-fifo-ui.cjs` passed. Stock reference and transaction layout scripts also passed.

## Known failure evidence and limits

- `assistant-ui.cjs` expects the retired `Open CRM AI assistant` icon; `solar-chatbot-ui.cjs` targets the retired standalone chatbot. These are obsolete feature contracts, not acceptance tests for the new SolOps AI panel.
- `bold-lead-cards-ui.cjs`, `common-leads-ui.cjs`, `compact-leads-ui.cjs` and `reference-leads-ui.cjs` pass their Admin case and then expect zero Export buttons for the next role; actual count is one. The assertion conflicts with the current UI, but baseline equivalence was not established. Review against the existing Manager access specification before changing it.
- `application-project-buttons.cjs` resolves the Edit details button, but the `#workspace-boot` overlay intercepts clicks. Several full-route fixtures similarly wait for content behind or after workspace boot. These remain unresolved fixture/boot-path failures; no product regression conclusion is established.
- `route-recovery-ui.cjs` reports a module response with `application/json` MIME instead of JavaScript, consistent with an overly broad API route mock. It also logs a blocked proxy request. No mock fixes were applied.
- AiSensy, AMC, settings, reporting and other locator failures are retained as failures rather than silently treated as passes. Missing or renamed controls, incomplete mocks and actual regressions need individual investigation.
- No missing explicitly referenced fixture files were found by the filename audit.
- External image/resource requests are intentionally blocked, so tests depending on them can fail. The 45-second cap and concurrent browser load can also prevent a complete script run.
- This broad run does not replace native Flutter tests, live Gemini end-to-end tests, authenticated API/database checks or a clean baseline browser run.

## Artifact side effects

The initial batch wrote screenshot/PDF output to existing `release-reports` paths. After detection, the wrapper redirected subsequent literal `release-reports` paths to `.tmp/solops-ai/regression-artifacts/release-reports`. Twenty-five tracked files were observed dirty, covering GST phase2 create1440, phase6 PDF/PNG390+1440, and phase7 invoice/preview/quotation PDF/PNG390+1440 for Commercial and Residential. No clean pre-run status was recorded for those exact files, so **no restore was attempted**. The exact list is in `.tmp/solops-ai/frontend-generated-tracked-artifacts.json`; retain or restore only after confirming their prior state.

## Per-script outcomes

Raw final results: `.tmp/solops-ai/frontend-regressions.json`. Logs: `.tmp/solops-ai/regression-<script>.log`. Fixture audit: `.tmp/solops-ai/frontend-fixture-audit.json`. These are local QA artifacts and must not be committed as customer evidence.

| Script | Result | Seconds |
|---|---|---:|
| `activity-v2-ui.cjs` | passed | 14.6 |
| `admin-charts-ui.cjs` | failed | 42.7 |
| `aisensy-ui.cjs` | failed | 33.2 |
| `amc-ui-smoke.cjs` | failed | 35.7 |
| `application-project-buttons.cjs` | failed | 36.1 |
| `application-project-guard.cjs` | passed | 15.7 |
| `assistant-ui.cjs` | failed | 33.5 |
| `audit-ui.cjs` | timeout | 47.8 |
| `birthday-studio-ui.cjs` | passed | 14.3 |
| `black-text-preview.cjs` | failed | 37.4 |
| `bold-lead-cards-ui.cjs` | failed | 22.9 |
| `calculator-fix-ui.cjs` | passed | 15.2 |
| `calculator-ui.cjs` | timeout | 51.6 |
| `calendar-ui.cjs` | passed | 0.9 |
| `common-followups-ui.cjs` | failed | 43.3 |
| `common-leads-ui.cjs` | failed | 32.2 |
| `compact-leads-ui.cjs` | failed | 35.3 |
| `company-branding-test.cjs` | passed | 18.0 |
| `company-enquiry-ui.cjs` | timeout | 47.3 |
| `customer-action-size-ui.cjs` | passed | 17.4 |
| `customer-delete-ui.cjs` | failed | 40.6 |
| `customer-directory-ui.cjs` | failed | 30.7 |
| `customer-form-ui.cjs` | passed | 10.4 |
| `customer-loan-profile-ui.cjs` | passed | 27.4 |
| `customer-money-ui.cjs` | timeout | 72.5 |
| `customer-reference-ui.cjs` | passed | 24.5 |
| `customer-stock-ui.cjs` | failed | 22.1 |
| `customer-ui-smoke.cjs` | failed | 41.4 |
| `field-ui-smoke.cjs` | timeout | 82.0 |
| `finance-ui-smoke.cjs` | timeout | 45.2 |
| `finance-ui.cjs` | passed | 35.4 |
| `global-search-ui.cjs` | passed | 35.4 |
| `gst-phase2-ui.cjs` | failed | 36.7 |
| `gst-phase4-ui.cjs` | failed | 33.5 |
| `gst-phase6-ui.cjs` | passed | 14.9 |
| `gst-phase7-ui.cjs` | passed | 25.3 |
| `gst-rules-ui.cjs` | failed | 38.3 |
| `invoice-list-ui.cjs` | passed | 27.1 |
| `late-survey-ui.cjs` | timeout | 64.6 |
| `lead-delete-ui.cjs` | failed | 36.2 |
| `lead-detail-pdf-ui.cjs` | passed | 16.2 |
| `lead-sidebar-ui.cjs` | failed | 36.7 |
| `loan-customer-ui.cjs` | passed | 22.4 |
| `login-sessions-ui.cjs` | timeout | 65.0 |
| `manager-conversion-ui.cjs` | failed | 34.7 |
| `manager-ui-smoke.cjs` | timeout | 136.0 |
| `meta-lead-ads-ui.cjs` | passed | 13.9 |
| `meta-leads-ui.cjs` | timeout | 58.7 |
| `meta-notification-ui.cjs` | passed | 11.9 |
| `notifications-ui.cjs` | passed | 14.5 |
| `orange-theme-preview.cjs` | passed | 18.6 |
| `project-portal-navigation.cjs` | passed | 23.0 |
| `project-stages-ui.cjs` | passed | 26.5 |
| `project-ui-smoke.cjs` | timeout | 46.7 |
| `pwa-ui.cjs` | failed | 32.5 |
| `quotation-form-ui.cjs` | timeout | 53.0 |
| `quotation-generate-ui.cjs` | timeout | 59.4 |
| `quotation-list-ui.cjs` | passed | 25.3 |
| `quotation-no-gates-ui.cjs` | failed | 10.8 |
| `quotation-steps-ui.cjs` | timeout | 53.0 |
| `recent-leads-ui.cjs` | failed | 42.0 |
| `reference-leads-ui.cjs` | failed | 25.4 |
| `report-entitlement-smoke.cjs` | passed | 8.4 |
| `report-explorer-ui.cjs` | timeout | 65.6 |
| `reports-ui-smoke.cjs` | failed | 39.5 |
| `route-recovery-ui.cjs` | failed | 35.4 |
| `scanner-ui.cjs` | passed | 29.3 |
| `select-release-ui.cjs` | passed | 8.7 |
| `session-security-ui.cjs` | timeout | 54.2 |
| `settings-ui.cjs` | failed | 28.4 |
| `single-call-ui.cjs` | passed | 13.3 |
| `solar-chatbot-ui.cjs` | failed | 33.6 |
| `solops-ai-ui.cjs` | passed | 34.7 |
| `stock-fifo-ui.cjs` | passed | 11.1 |
| `stock-reference-ui.cjs` | passed | 24.2 |
| `stock-transactions-layout.cjs` | passed | 27.8 |
| `stock-ui.cjs` | timeout | 57.1 |
| `subsidy-quotation-ui.cjs` | passed | 21.2 |
| `survey-booking-ui.cjs` | failed | 43.9 |
| `tenant-email-ui.cjs` | passed | 9.1 |
| `undo-conversation-ui.cjs` | failed | 33.4 |
| `user-form-ui.cjs` | passed | 13.1 |
| `users-branding-ui.cjs` | failed | 33.2 |
| `users-directory-ui.cjs` | passed | 17.2 |
| `workspace-boot-ui.cjs` | failed | 39.8 |
| `workspace-loader-ui.cjs` | failed | 37.4 |
