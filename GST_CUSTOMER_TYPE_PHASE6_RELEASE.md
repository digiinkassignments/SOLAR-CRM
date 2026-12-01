# GST customer type — Phase 6 release

Deployed 27 November 2026. Backup: `/var/www/solar_crm/backups/gst-phase6-20261127-142734`.

## Delivered
- `GET /reports/billing-tax`: Revenue, Commercial GST summary and Super Admin/Finance Non-GST documents. Live database role checks; Manager/Sales scopes enforced in SQL. Finance portal receives only the two new report GET endpoints, not general Reports administration.
- Revenue uses saved issued invoice totals and saved GST; quotations and opening records are excluded. Credit notes reduce value on their own date. With GST and without GST are labelled and both remain visible for mixed selections. Non-GST tax is numeric 0.
- GST summary includes Commercial Tax Invoices and related credit notes. Industrial, missing legacy customer types and non-GST exceptions are excluded explicitly.
- Non-GST document list includes issued quotations, invoices and credit notes, customer type, value, date/month and issuing user. Invoice issue audit resolves the actual issuer; old documents and quotations explicitly label creator fallback when an issue actor was never recorded. No current customer type or tax rule is used to reclassify history.
- Financial Reports and Finance dashboard show the report panel; Admin and Manager dashboards show a compact scoped invoice-revenue summary.
- Date filters, pagination, Indian currency formatting and CSV/XLSX/PDF downloads. XLSX contains Summary and Documents sheets with numeric zero tax. CSV streams the full selection in batches. XLSX/PDF exports require at most 10,000 documents and tell users to narrow the range otherwise. Each request rechecks permissions.
- Existing immediate/background invoice packs include document type, saved customer type, GST amount, without-GST and with-GST values, excluding drafts/cancelled records. Existing financial CSV clearly distinguishes original tax values from credit-adjusted contract totals.
- Missing legacy credit tax snapshots are flagged for review; they are never silently recalculated using current GST rules. Historical financial fields are not rewritten.

## Verification
- Unit validation: permissions, dates, non-GST zero and saved tax values.
- Isolated real MySQL fixtures: Commercial-only GST, non-GST access, actual invoice issuer, mixed revenue, credits, unknown historical type, team scope, date filters, pagination, CSV and unchanged invoice records.
- Desktop 1440px/mobile 390px report UI: actual CSV/XLSX/PDF downloads, numeric Excel zero and no document overflow. Screenshots in release-reports/gst-phase6-*.png.
- Production builds locally and on VPS; backend syntax checks; server-side historical invoice/quotation/opening snapshot comparison unchanged.
- Live authenticated API checks: role restrictions, Commercial-only rows, non-GST zero, revenue tax reconciliation, CSV and HTTP 200.

No mobile app changes or GitHub push in this phase.
