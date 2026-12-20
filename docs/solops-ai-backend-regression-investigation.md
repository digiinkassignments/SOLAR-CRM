# Backend regression investigation - current status

20 December 2026. Fresh complete backend run with an isolated local Redis: **686 tests, 686 passed, zero failed, zero skipped**, 11.442 seconds. Evidence: `.tmp/solops-ai/backend-final-frozen-dec20.log`. Targeted signup integration: 12 passed. Counts overlap and are not additive.

A newly executed opt-in test exposed unsupported `SET KEEPTTL` on the installed Redis3 runtime: failed OTP attempts did not persist. `emailFirstTrial.js` now atomically preserves the existing positive PTTL with `SET PX`, rejecting invalid/expired TTL. Lockout still occurs after five wrong attempts. Added assertions verify persisted attempt count and that the original expiry is not extended or removed. The original failed run remains diagnostic evidence (`redis-trial-dec20.log`); the fixed run is `redis-trial-fixed-dec20.log`. No real mail or provisioning occurred.

The announcement lock correction now has an additional focused regression verifying acquired-name parity, no release of an unacquired lock, and connection release even when unlocking fails. Strict report/chart/argument-feedback tests also pass. The original fourteen failures remain resolved as described below.

Final existing-CRM integration matrix: **27/27 suites passed on 20 December**, reporting 720 heterogeneous checks/scenario groups (not unique assertions). See [database matrix](solops-ai-existing-mysql-regression.md).

Additional genuine regressions found and fixed during that execution:

- Warranty updates now preserve the local calendar date of MySQL Date objects instead of passing a weekday string to a SQL DATE column. Existing string handling and certificate protection remain unchanged.
- Bulk-import notification dispatch now receives `req.db`, keeping notification persistence inside the authenticated tenant.
- A duplicate-lock lease deliberately exposes `getConnection`; treating it as a pool caused infinite recursion in lead updates. A server-owned lease marker now preserves the outer transaction. Schema preparation occurs on the real pool before locking, and timeline schema work skips a lease. Real injected post-update audit failure proves the lead change rolls back. Four focused tests cover pool versus lease ownership, rollback, no lease DDL and exact tenant notification routing.

Earlier diagnostic counts below are historical and superseded by the current results above.


# Backend regression investigation ? 18 December 2026

The fourteen failures in the previous 648-test run were investigated against current source and approved requirements. No skipped tests were added and no source permission, financial arithmetic, handover or subsidy rule was relaxed.

## Genuine source defects corrected

- `invoiceModel.createInvoice` used 47 placeholders for 46 columns and 46 bound values. Corrected the placeholder count only. The quotation create/edit/duplicate and invoice calculation/binding test now reaches and verifies this path.
- GST policy reasons remain optional. Malformed non-text reasons now return validation error instead of silently becoming an empty reason; blank text remains valid. Explicit boolean, version and role guards remain tested.

## Stale contracts and incomplete fixtures corrected

- Lead model VM fixture now supplies the actual current manager scope helper, including Meta visibility.
- Customer conversion fixture loads the actual shared conversion service; authorization, saved profile, opening capacity, reuse and missing-capacity checks remain exercised.
- Manager customer tests now require company-wide reads, explicit My Customers filtering, and unchanged team restrictions for mutations. Sales scope and Finance exceptions remain asserted.
- Receipt fixtures supply current credit-note balance reads, allowing retry, overpayment and rollback assertions to execute the real receipt service.
- Tax controller fixture includes mandatory customer type, current source rule/state/cashflow reads, draft state, current policy persistence SQL and Express-style body. Shared frontend/backend arithmetic is compared by execution across 48 inputs, rather than requiring identical source text; the backend-only GST-disabled policy mode is separately verified. No frontend policy option was added.
- Field tests no longer expect retired work-log/material/serial product forms. They explicitly assert those kinds are rejected and exercise the actual supported survey HTTP lifecycle: valid/invalid drafts, ownership, version conflict, deduplicated private evidence, failed source-write rollback, persisted completion values, duplicate submit, immutable completed record and review authorization/state rejection. The existing separate survey completion tests retain all three feasibility branches. No removed form was restored.

## Results

- Focused supported survey suite: 6 passed, 0 failed.
- Focused GST rule validation: 2 passed, 0 failed after final non-text validation change.
- Complete backend top-level `*.test.js` suite: **669 tests; 658 passed; 0 failed; 11 skipped**, exit 0, 33.923 seconds. Log: `.tmp/solops-ai/backend-regressions-full-fixed.log`.
- The eleven pre-existing integration/environment opt-in skips remain skips, not passing execution. This unit run is distinct from isolated MySQL, browser and live provider acceptance.

Changes are local only. No Flutter files, real customer data, production database initialization, push or deployment were used.
