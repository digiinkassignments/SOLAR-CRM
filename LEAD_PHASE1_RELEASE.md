# Lead redesign Phase 1 — 27 November 2026

Implemented and deployed a shared backend status/next-step summary for lead lists and lead detail. The Box card consumes the summary for badge, pipeline position, next-step fields and primary action. Existing colours and action-menu icons were retained.

The summary reconciles scheduled/completed surveys and sent/accepted quotations. Lost, On Hold and Invalid remain side statuses and retain their preceding pipeline step where historical evidence exists. A feasible-survey project alone does not mark a sale Won. Explicit backward changes require the Change status endpoint and a reason; edit/follow-up writes cannot silently change stages.

Legacy status aliases are normalized conservatively. SOLAR SETUP DONE requires a linked customer/project before mapping to Won. Unknown labels and scheduled leads without survey records are reported for review, never inferred from remark prose.

## Migration

- Tenant report, original table backups and application results: `/var/www/solar_crm/backups/lead-phase1-20261127/`.
- Two reviewed stored-status corrections were applied with per-lead transactions and Status Reconciled activity entries.
- Final dry-run: tenant 001 inspected 14, automatic changes remaining 0, exceptions 3; tenant 002 inspected 207, changes remaining 0, exceptions 69. Counts are point-in-time; the CRM remained in use during verification.
- Exceptions: 69 scheduled leads have no survey record; 3 have the ambiguous Project In Progress label.
- ID-only review CSV: `release-reports/lead-phase1-unmapped.csv`.
- Last code backup: `/var/www/solar_crm/backups/timeline-edit-20261127-062901/`.

## Validation

25 focused summary/card/link tests passed. Local and VPS production builds passed. Synthetic desktop (1440px) and mobile (390px) component checks covered primary callbacks, rendering and page overflow. Read-only authenticated Admin/Manager/Sales lead-list calls returned HTTP 200 in both tenants; tenant 001 Manager had no scoped rows. Final measured API calls were 12–155ms, with up to 50 leads; these are smoke measurements, not a load benchmark.

Phase 2 alerts/filter parity, Phase 3 action workflows, archive/restore, notification coverage and final acceptance/load testing remain separate work. The 72 legacy data exceptions require real data correction or business review before historical consistency can be claimed for every record.
