# Customer-type GST: Phase 2 release

Released to web/backend on 27 November 2026. This completes the Customer Type & Backend Calculation phase, not the full quotation/invoice specification.

## Implemented

- Manual customer creation requires a valid type. Existing `solar_requirement` is the canonical customer field; `customer_type` is accepted as an API alias. Updates validate the supplied or saved type.
- New quotations require Residential, Commercial or Industrial. Drafts can change type and recalculate from the tenant policy; issued quotation type/treatment is locked. Historical issued records with no type retain their original treatment rather than receiving a guessed type.
- Tax is derived server-side. Client `gst_amount`, `total_amount` and `net_payable_amount` cannot set the saved calculation. An inconsistent `gst_applicable` or `none` method is rejected.
- Shared server calculation handles composite, itemised, discount allocations and zero GST. Line items are recalculated when draft type changes. New policy-based quotations treat subsidy as information and preserve the full payable total; historical issued subsidy treatment is retained.
- Create/edit forms use a debounced backend preview and block submission while calculation is pending/invalid. Customer type is required, normal users have no free GST on/off control, and the create form supports explicit Draft saving.
- Super Admin can submit an explicit document GST exception with a mandatory reason. Rule version/expected status, effective status, exception flag and reason are persisted. A `GST exception` badge/tooltip is visible in quotation card/table views and the editor shows the reason.
- Override reason and old/new policy are audited transactionally in `crm_document_gst_policy_audit`. A strict Super Admin audit endpoint prevents the existing Finance portal role shortcut from granting administrative audit access.
- Issued-to-Draft downgrade is blocked in edit and status APIs. Duplicate produces a new policy-derived draft. Issuing a draft rechecks the current rule. Draft sharing/acceptance is blocked until issue.
- Global Manager routing recognises `gst-preview` as an operation, not an ID. Quote IDs supplied to the preview still pass existing own/team access checks.

## Residential gate

Both live tenants have Residential Not charged pending CA acknowledgement. Preview/create will explain that Super Admin must activate the policy under Settings > General & Company > GST rules by customer type. No company CA declaration was submitted on the user's behalf. A Super Admin charged exception does not activate residential non-GST.

## Verification

- Six relevant local unit tests passed (Phase 1 settings plus Phase 2 rule derivation, override restrictions/reason, composite/itemised/zero calculations, discount allocations, issued locks).
- Twelve isolated MySQL/HTTP scenarios passed, using real quotation/customer routes, governance, Manager middleware, and a simulated Finance portal context. Cases covered mandatory type, CA gate, protected overrides/audit, preview/save parity, forged totals, draft/issue locks, duplicate metadata, later rule changes, customer validation and real audit-trigger failure rollback. No test customer/document was created in production.
- Actual local create and edit forms passed Chromium fixture checks at 1440px and 390px: type changes, server preview, normal-user controls, save payload and no document overflow. These used mocked API responses; backend calculation was separately verified against MySQL.
- Local and VPS production frontend builds passed; backend syntax passed. Existing bundle-size warning remains.
- Live public API previews passed for Admin/Manager/Sales in both tenants: 100000 composite base -> 8900 GST -> 108900 payable despite 78000 informational subsidy; Residential pending -> 409; unauthorized override -> 403.
- Historical quotation financial hashes matched before/after release: 3 records in tenant001 and 8 in tenant002. GST/totals/status/net payable were not changed by deployment.
- PM2 online PID 1187473, restart count 100.

## Scope still pending

Quotation/public preview/PDF presentation cleanup belongs to Phase 3. Invoice inheritance, invoice/credit-note enforcement and numbering belong to Phase 4. Invoice GST API behaviour was not migrated in this phase. Bulk import/report/ledger-wide work and mobile APK changes are later phases. Existing issued quotations can retain historical legacy type information; new/draft quotations must have a valid type before policy calculation/issue. Duplicating an unlinked legacy quotation without a recorded type requires an explicit type rather than a guessed classification.

## Release records

Backups: `/var/www/solar_crm/backups/timeline-edit-20261127-094441` and `/var/www/solar_crm/backups/timeline-edit-20261127-094808` (Manager preview/strict audit follow-up).

Only exact live-baseline patches and new phase-two files were deployed; unrelated local working-tree changes were excluded. GitHub was not pushed in this phase.

Evidence: `release-reports/gst-phase2-postflight.json`, `gst-phase2-historical-before.json`, and `gst-phase2-create/edit-1440/390.png`.

Repeat unit checks: `node --test solar_crm_backend/tests/quotationGstPolicy.test.js solar_crm_backend/tests/customerTypeGstRules.test.js`.

Repeat isolated API checks: `RUN_GST_PHASE2_QA=1 GST_PHASE2_BACKEND_ROOT=<staged-backend> node tests/integration/quotationGstPolicy.mysql.cjs`. Requires the dedicated `crm_lead_phase6_20261127` fixture database/users; the harness resets policy fixtures and creates test quotations/customers only there.

UI checks: start frontend Vite on port 5193, then `node scripts/gst-phase2-ui.cjs` using the existing local Playwright/Chrome installation. Fixtures are outside the production entry point.
