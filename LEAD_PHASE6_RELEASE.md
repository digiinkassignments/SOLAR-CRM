# Lead Management Phase 6 verification and release

Released to VPS on 27 November 2026. Web/backend scope; no mobile APK release in this phase.

## Fixes found during verification

- Engineer could read commercial lead details and potentially edit through the general Lead API. Commercial Lead routes now enforce roles 1/2/3 on the server. Assigned survey workspace remains available to engineers.
- Legacy lead quotation/invoice PDF endpoints lacked own/team checks. Both now check active lead access before generating a PDF.
- Manager own leads were omitted by team-only scope. List, detail, follow-ups, events and archive/restore scope now include directly assigned leads as well as the manager's team, while excluding other teams.
- Updated MUI checkbox accessibility props, stable menu item keys, disabled-action helper layout, date/time labels, reason max length and malformed separators.

## Evidence

- 34 unit tests passed, zero failures: state summaries, legacy mappings, activity cards/links, duplicate normalization and alerts/time boundaries.
- 18 isolated MySQL/HTTP integration scenarios passed, zero failures. Actual deployed backend routes/services, separate empty schema plus fictional records. No production customer writes; external push disabled in test process.
- Chromium component regression at 1440x1000 and 390x1000 passed. Box/Table/Grid shared data, booked/Won menus, disabled reasons, selection hiding actions, keyboard Escape, single-step mobile layout, bottom sheet and no document overflow. These are fixture-based UI checks, not a full live customer end-to-end session.
- Latest filtered/sorted 50-row isolated API: 25 ms. Public tenant 50-row Admin/Manager/Sales checks: 72/106/42 ms. This measures API response, not full page load on a slow connection.
- Public post-deploy checks: both tenants deny Engineer detail/PDF/timeline access with HTTP 403; survey workspace HTTP 200. Admin/Manager/Sales list requests HTTP 200.
- Production frontend build and backend syntax checks passed. Existing large-bundle warning remains.
- PM2 online PID 1182256, restart count 97. Restart startup briefly returned 502 while initialization ran; subsequent public API probes passed after listener became ready.

## Acceptance matrix

| # | Requirement | Evidence/result |
|---|---|---|
| 1 | Schedule survey updates status, engineer/date/time/scheduler | Isolated API PASS |
| 2 | Reschedule updates time and history | Isolated API PASS; missing reason blocked |
| 3 | Cancel with reason returns Qualified | Isolated API PASS |
| 4 | Overdue follow-up red | Unit PASS |
| 5 | New lead no contact two days red | Unit PASS |
| 6 | Unassigned red | Unit PASS |
| 7 | Survey within 24h amber | Unit PASS |
| 8 | Booked survey menu reschedule/cancel, no schedule | Desktop/mobile component PASS |
| 9 | Won menu customer/project, no quote/lost | Desktop/mobile component PASS |
| 10 | Disabled action explains reason | Desktop/mobile component PASS |
| 11 | Archive removal/restore | Isolated API PASS; confirmation handler reviewed |
| 12 | Sales no assign/archive/permanent delete | Isolated API PASS |
| 13 | Lost needs reason | Isolated API PASS |
| 14 | Conflicting discussion needs confirmation | Isolated API PASS including exact activity ID; prompt implementation reviewed |
| 15 | Edit phone duplicate | Isolated API 409 PASS; cross-scope phone masked; popup wiring reviewed |
| 16 | Box/Table/Grid consistent | Desktop/mobile component PASS using identical server summary fixture |
| 17 | Alert filter and next-action sorting | Isolated API PASS, 50 rows |
| 18 | Shared activity includes survey event, protected by scope | Isolated API PASS; activity window wiring reviewed |
| 19 | Phone single-step and bottom-sheet menu | 390px Chromium PASS |
| 20 | Migration and unmapped report | Isolated dry-run/apply/repeat PASS; live report has 72 unresolved exceptions |

## Migration exceptions: not a clean 100% migration

Live read-only reconciliation inspected 221 leads: zero safe outstanding changes, 72 requiring manual review (3 in tenant001, 69 in tenant002). Legacy project statuses and scheduled labels without corresponding survey evidence cannot safely be guessed. IDs/reasons only are in `release-reports/lead-phase6-tenant*-migration.json`. No names or phone numbers in those reports.

Permanent deletion of archived leads with business/survey/document relationships remains intentionally blocked until those relationships are resolved; unlinked typed-confirmation purge and retained non-PII audit passed.

Push/device delivery and full physical-device/mobile-app behavior were not validated. Queue idempotency, notification redaction and reconciler SQL were validated in the isolated schema. This report does not claim all acceptance criteria were exercised as full live-browser end-to-end tests.

## Deployment and rollback

- First backup: `/var/www/solar_crm/backups/timeline-edit-20261127-090332` (route/UI fixes).
- Second backup: `/var/www/solar_crm/backups/timeline-edit-20261127-090753` (manager scope).
- Minimal live-baseline patches only; unrelated working-tree changes were not deployed.
- No GitHub push made in this phase.

## Repeat checks

Unit: `node --test solar_crm_backend/tests/leadStateSummary.test.js solar_crm_backend/tests/leadCardActivity.test.js solar_crm_backend/tests/leadActivityLinks.test.js solar_crm_backend/tests/duplicateRecords.test.js solar_crm_backend/tests/leadAlerts.test.js`

Isolated integration: create empty schema `crm_lead_phase6_20261127` using tenant table definitions, then run `RUN_LEAD_PHASE6_QA=1 LEAD_PHASE6_BACKEND_ROOT=<staged-backend> node tests/integration/leadPhase6.mysql.cjs`. This truncates only that hard-coded QA database. Never substitute a production database.

UI: start frontend Vite on 127.0.0.1:5193, then `node scripts/lead-phase6-ui.cjs` (uses existing local Playwright installation and Chrome). Test fixture under `solar_crm_frontend/scripts/qa/lead-phase6` is not part of the production entry point.
