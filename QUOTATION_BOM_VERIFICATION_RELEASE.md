# Quotation BOM verification and web release — 28 Nov 2026

Released to https://digiinksolutions.solops.cloud/. Final rollback backup: `/var/www/solar_crm/backups/quotation-bom-20261128-051908`.

## PDF acceptance cases

| # | Case | Check and outcome |
|---|---|---|
| 1 | 3 kW, 620 Wp, 5 panels | Saved-scope renderer and extracted PDF: 5 Nos, 620 Wp, total 3.1 kWp. Passed. |
| 2 | Empty count | Actual form suggests 5, editable apply action. Backend blocks issuing without matching equipment confirmation. Passed. |
| 3 | Actual inverter 5 kW | PDF extraction contains inverter capacity 5 kW independently of 3 kW system capacity. Passed. |
| 4 | 5 kW inverter / 3.1 kWp panels | Actual form shows configurable ratio warning; validation accepts the confirmed values. Passed. |
| 5 | GI structure | PDF saved row uses Set, quantity 1, with no system kW in quantity. Passed. |
| 6 | Empty cables, boxes, earthing | Renderer contains only entered three equipment rows. Explicit standard-inclusion action adds visible rows with blank quantities. Passed. |
| 7 | Blank make | Saved-scope output shows dash, no Reputed make. Passed. |
| 8 | Wp unit with panel count | Backend BOM validation rejects invalid unit; structure kW unit also rejected. Passed. |
| 9 | Capacity changes, count unchanged | Actual form keeps count 5, updates mismatch warning and invalidates previous confirmation. Passed. |
| 10 | HSN default | No 8443 default remains in quotation form. QA Settings stores explicitly approved codes and rejects 8443 configuration. Passed. |
| 11 | PDF versus saved values | Saved-scope checks plus actual PDF text extraction verify panel, inverter and structure values. Public preview and download reference the same renderer. Passed. |
| 12 | Removed BOM line | Renderer excludes removed inverter row; Include in PDF filtering uses saved true flags only. Passed. |
| 13 | Revision preserves previous BOM | Real isolated MySQL: revision 1 remains unchanged after duplicate capture; revision 2 records old/new count; rolled-back revision 3 is absent. Passed. |
| 14 | Historical mismatch report | Real isolated MySQL flags absent BOM/wattage and text-versus-inverter rating mismatch; manual-review report returns the record. Passed. |

## Additional checks

- Actual equipment/BOM components checked at 1440 px and 390 px; no page-level horizontal overflow. BOM table scrolls within its container. Fixed mobile action layout and MUI 9 input accessibility props discovered during checks.
- Generated PDF visually inspected and text extracted; warnings and invented standard equipment absent.
- Backend syntax checks and VPS production build passed. Existing XLSX/chunk-size build warnings remain.
- Isolated database `crm_bom_release_20261128` used for service/storage checks; fixture quotation/history rows cleaned. No production customer data used in tests.
- Schema preparation compared historical quotation values before/after across both deployed databases; values preserved.
- Live authenticated settings, historical report and audit endpoints returned success. Unauthenticated access blocked; engineer settings/report access blocked. Test tokens stayed on VPS and were not copied locally.
- Final release manifest confirms **25 targeted source files and all 37 compiled files** match local/VPS byte for byte. Previous local dist retained under `.tmp/bom-release/`.
- Preserved custom survey time: the earlier deployment had updated dist without updating the VPS survey source. Included the already-authorized ScheduleSurveyModal source change so rebuilding retains Custom time.

## Scope and limitations

These checks use fixture UI/PDF data and isolated real MySQL service checks, plus read-only live API checks. They do not create or revise a real client's live quotation. Historical equipment that was never recorded cannot be reconstructed; it is flagged for manual review. HSN/SAC defaults start blank until company approval is recorded in Settings. No GitHub push or mobile release was performed. Unrelated local work remains outside this targeted source release.
