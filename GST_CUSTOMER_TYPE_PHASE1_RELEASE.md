# Customer-type GST rules: Phase 1

Released to VPS, 27 November 2026.

## Where to use
Super Admin > Settings > General & Company > GST rules by customer type.

- Commercial: Charged.
- Industrial: Charged initially; client confirmation note visible.
- Residential: proposed Not charged, initially inactive. Activate only after checking the CA-confirmation checkbox, entering acknowledgement name and a mandatory change reason.
- Rules, acknowledgement and change history are tenant-specific.
- Every edit is restricted to Super Admin by the backend. Manager, Sales, Engineer and Finance cannot read or write the administrative policy endpoints.
- Audit records actor ID/name, old/new snapshots, reason and UTC timestamp; UI displays IST.
- First residential CA acknowledgement persists across subsequent rule changes. Concurrent edits use version checks. Audit failure rolls back the policy change.

## Scope
Central policy settings only. Existing quotations/invoices, totals, existing global tax controls and issued records have not been migrated or recalculated. Phase 2 must consume this table and respect the enabled flag before using its policy. No CA declaration was made on the customer's behalf; both live tenants remain residential-pending.

## Validation
- Two local unit tests passed (input validation and all non-admin handler actions denied).
- Isolated MySQL checks passed: defaults, missing acknowledgement/name/reason blocks, first acknowledgement retention, competing-edit conflict, atomic audit rollback, old/new/user/time audit and non-admin read/write/history denial.
- Chromium UI fixtures passed at 1440 and 390px: reason/CA/name gating, save payload, history, no horizontal overflow; screenshots in release-reports/gst-phase1-*.png.
- Production build and service syntax passed.
- Public live checks passed in both tenants: Super Admin list/history HTTP200; Manager/Sales/Engineer GET/PUT/history HTTP403. Finance denied in isolated tests; no active live Finance account was available in the probe.
- Live initial rules verified: Commercial/Industrial enabled Charged, Residential disabled Not charged, no acknowledgement.
- PM2 online PID 1183935, restart count 98.

## Files
Backend service: solar_crm_backend/services/customerTypeGstRules.js; routes: settingsRoutes.js.
Frontend component: CustomerTypeGstSettings.jsx, mounted in Settings.jsx for Super Admin only.
Tests: customerTypeGstRules.test.js, tests/integration/customerTypeGstRules.mysql.cjs and scripts/gst-rules-ui.cjs.

## Release
Minimal patches against exact live baselines; backup /var/www/solar_crm/backups/timeline-edit-20261127-092126. Two new additive files uploaded before route/UI integration. Production existing documents were not modified. GitHub was not pushed in this phase.
