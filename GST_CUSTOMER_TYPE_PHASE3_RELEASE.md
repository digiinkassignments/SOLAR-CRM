# GST Phase 3: Quotation form, preview and PDF

Released on VPS 27 November 2026. Backup: `/var/www/solar_crm/backups/timeline-edit-20261127-095745`.

- Non-GST quotation forms hide HSN, GST rates, method and tax summary. Prices remain visible. Commercial composite/itemised behavior retained.
- Saved GST treatment controls PDF presentation; historical issued treatment and approved exceptions remain authoritative. Exception reason appears on the PDF.
- Non-GST PDFs omit GSTIN, HSN, GST columns, tax summary and composite explanation. No place-of-supply field is introduced.
- Public preview and downloaded PDF share the same renderer. Saved total is the payable total; subsidy is informational and never deducted in display or sharing.
- No historical financial records were rewritten. Residential non-GST remains gated by Phase 1 company CA acknowledgement; no acknowledgement was fabricated or activated during release.

Validation: local and VPS production builds passed. Actual jsPDF documents generated for Residential/non-GST, Commercial/composite and Commercial/itemised; assertions verified tax-field visibility and full payable amount with subsidy. Residential document visually inspected. Website HTTP 200; backend online, PID 1188396. Evidence under release-reports/gst-phase3-*.

Scope excludes invoice migration and mobile app. GitHub push not performed in this phase.
