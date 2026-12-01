# Phase 5: Ledger, import and existing records

Deployed on 27 November 2026. VPS backup: `/var/www/solar_crm/backups/gst-phase5-20261127-140145`.

- Ledger continues to use saved invoice gross_total and opening-record invoice_amount. No current GST rule is applied again on ledger reads. Existing receipt/loan/refund formulas and informational subsidy treatment are retained.
- CSV/XLSX template adds Amount basis and GST amount. `final` is the backward-compatible default: the entered amount is already the final invoice total. `base` is accepted for Commercial/Industrial only and requires the actual original GST amount; final total equals base plus GST. Explicit GST avoids assuming a rate or altering historical tax treatment. Residential uses final amounts.
- Preview and commit use customerLedger.importFinancials, including overpayment warnings and refund validation. Import stores the input basis, entered amount, GST, final amount and customer type in import_amount_snapshot. Previous opening records retain null metadata and unchanged amounts. Imports are opening records, not newly issued tax invoices; no current CA acknowledgement is fabricated and no automatic refund message is introduced.
- New projects snapshot customer_type from their quotation, otherwise customer/lead, or accept an explicit property type. A linked quotation's type must match. Different property types can use separate projects without changing the customer's type. Existing projects remain null rather than guessing a historical type. Type changes to an already typed project are blocked; create a separate property/project. Feasible-survey conversion stores the lead's type on the new project.
- No historical invoice/quotation tax or total backfill, renumbering or recalculation runs.

Validation: backend syntax; local import/ledger assertions; frontend production build locally and on VPS; additive schema preparation with server-side pre/post hashes of invoice, quotation and opening financial fields; authenticated live import preview for commercial base/GST, residential final, overpayment/refund and invalid residential base; live customer page HTTP 200. No customers were created during the live preview checks. Full interactive project-creation and real-file import acceptance checks have not been run.

No GitHub push in this phase. Mobile app changes are outside this phase.
