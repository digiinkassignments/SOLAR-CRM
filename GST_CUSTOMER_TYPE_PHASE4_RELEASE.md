# GST Phase 4: invoices, conversion and correction credit notes

Implemented and released to the web application on 27 November 2026.

## Billing behavior

- Quotation conversion takes pricing and GST treatment from the server-side saved quotation. Linked drafts retain that treatment; an explicit draft customer-type change uses the central rule and recalculates amounts.
- Standalone invoices require customer type. Sales cannot write invoices; Finance cannot bypass rules through a direct GST flag or none mode. Super Admin exceptions require a reason and are audited.
- New invoices use the full final amount; estimated subsidy is information only. Historical issued financial values remain unchanged.
- Drafts use temporary references and are not publicly shareable or payable. Final numbering occurs on issue: independent INV and BOS yearly sequences, protected against concurrent allocation.
- Super Admin chooses Invoice or Bill of Supply for non-GST documents in Settings > General / Company > GST settings > Invoice titles & numbering. Commercial documents are Tax Invoices. Title settings changes require a reason and version check.
- Draft editing uses optimistic versions. Issued invoices cannot be edited, returned to Draft, or deleted, including bulk deletion.
- Corrections issue a credit note for the full remaining invoice value. Original GST amounts and treatment are retained rather than recalculated from current rules. Separate CN-GST and CN-NGST series are used.
- Credit creation is idempotent and audited. A fully credited original permits one linked replacement draft. Original prices and receipts remain intact. Credit notes do not automatically refund cash or move receipts.
- Credit notes reuse the customer ledger source and are counted once. Drafts are excluded from customer collection balances. Payments against drafts or credited invoices are blocked.
- Public preview/PDF use the document title and hide GST fields for non-GST documents. Credit notes have an original-invoice reference. Company settings returned publicly use an allowlist.

## How to check

1. Invoices > Create invoice > choose customer type; Save draft or Issue invoice.
2. On a draft, Actions > Edit / issue draft. Check total after changing the type.
3. Convert an issued quotation; compare saved quotation pricing and invoice preview.
4. On an issued invoice, Actions > Billing history / credit notes. Enter a correction reason, issue the credit note, then Create replacement draft.
5. Use View / download credit note from billing history to see the customer document.

Residential Not charged remains subject to the existing CA acknowledgement gate. No acknowledgement was fabricated during release. Mobile app and the next reports phase are not included.

## Validation

- 16 real SQL/API scenarios passed locally and on the isolated VPS QA database: policy gates, inheritance, draft recalculation, issue locking, separate sequences, concurrent number allocation, retry idempotency, permissions, tax rounding, credit snapshots, replacement uniqueness, and rollback after audit failure.
- Actual components checked at desktop and phone widths. UI evidence: release-reports/gst-phase4-*.png. API test output: release-reports/gst-phase4-api.txt.
- Backend syntax and production frontend builds passed. Live API smoke checks passed and historical invoice financial hashes remained unchanged. Final website/backend health check passed.
- Automatic approval review rejected optional copying of a production admin session and verification metadata to the local machine. Those optional checks/exports were omitted; server-side live verification was completed.
- No production test invoices were created. No GitHub push was performed in this phase.

Main services: services/invoiceBilling.js and models/invoiceBillingRepository.js. Routes: controllers/invoiceBillingController.js and routes/invoiceRoutes.js. UI: InvoiceEditor, InvoiceCorrectionDialog and InvoiceBillingSettings.
