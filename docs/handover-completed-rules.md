# Single Handover stage and completion rules

Implemented locally on 20 December 2026 from the owner-approved Handover Completed Rules developer specification. This continuation has not been pushed or deployed.

## Behavior

- Completion requires only Plant Training Completed, App Demo Completed and zero balance due. Zero/unset contract value is accepted; customer signature never gates completion.
- The server calculates balance in paise: `max(0, final amount - customer payments - disbursed loans)`. Existing project receipt totals already include loans flagged as synced; those loans are not added twice. Only project-bound disbursements, or an unambiguous lead-bound loan, are counted. A missing loan table means no recorded loans; other database errors fail closed.
- GET and save return the authoritative same financial totals. Browser-supplied contract/receipt/balance snapshots cannot bypass completion validation. Handover saves persist server-calculated snapshots; payment editing continues through the existing project payment operation.
- Current unsaved training/demo controls drive the dropdown. Server and screen name all missing items; no empty pending message. Payment-card wording and simplified date/stage wording follow the specification.
- Eleven canonical project stages remain. Final Check Passed enters Handover; completed Handover advances to Subsidy Applied for applicable projects or Warranty and Service for non-applicable projects. Existing automatic tracker progression and manual subsidy milestones remain unchanged.
- Reporting/dashboard completion uses actual completed handover records or later lifecycle stages; pending Handover is not counted as completed. Historical labels remain readable.
- Orange primary controls, responsive dialog/card spacing and buttons follow the existing CRM design. Existing custom handover name, warranty, document and review fields remain available.

## Existing projects

The explicit, transaction-protected [legacy normalization](handover-legacy-stage-migration.md) converts active Handover Done projects to Handover with Completed handover status. Evidence, dates and all stage history are preserved. A repeated migration is a no-op. It requires a reviewed target and backup at deployment; it does not silently run on page load. No production data was changed.

## Verification

- Full backend unit suite: **695 passed, 0 failed, 0 skipped** with isolated local Redis.
- New actual isolated MySQL completion/payment/migration integration: **38 checks passed**. Includes spoofed browser totals, blocked-case rollback, synced/unsynced loans, residential/commercial next stages and exact history retention.
- Existing project-stage source regression: **38 checks passed**, with its retired-stage expectation updated to the new approved next stage.
- Existing subsidy MySQL integration: **18 scenario groups passed**, including role access, manual milestone preservation, transactional rollback and commercial applicability. An initial attempt used the wrong local fixture wrapper and failed on its missing master table; the established isolated safe preloader/template rerun passed.
- Responsive browser form tests: **36 checks passed at 390/768/1440 pixels** using the actual React form and mocked API. Checks are distinct from actual MySQL execution.
- Stage helper: **15 checks passed**, including numbering and historical aliases.
- Production frontend build passed; existing chunk-size warnings remain.

Local screenshots: `.tmp/handover-completed/zero-contract-390.png` and the corresponding tablet/desktop test artifacts. No Gemini calls, real messages, real customer data or Flutter/native changes were required.
