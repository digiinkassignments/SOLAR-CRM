# Reports & Analytics — coverage and acceptance

The new reporting centre adds a governed report explorer to the existing operational and Billing & GST reports. It uses the current company's database, not a shared reporting database. A report is a saved query definition, not a stale exported snapshot.

## Business coverage

39 datasets span leads, follow-ups, assignments, lead activity, customers, collection state/activity, milestones, quotations/revisions, invoices, actual invoice receipts, credit notes, refunds, opening balances, projects, stage changes, surveys, pre-install inspections, installation work logs, commissioning, final inspections, customer handover/ratings, warranty/AMC, service visits, AMC plans, subsidies, rejection logs, solar loans, loan/customer document verification, inventory, stock movements, stock alerts, purchase orders, team, field tasks, integration events, and welcome-mail delivery.

The library currently contains 73 templates available on the two checked tenant schemas. Missing tables/fields are marked unavailable or omit incompatible templates instead of inventing zero-filled results. The custom builder covers detail rows for every available dataset, including modules without a dedicated preset.

## Questions the client can answer

- Which source, city, segment, owner or date period produced enquiries and won/lost outcomes?
- Which follow-ups are overdue, which call outcomes occur most, and who is doing the work?
- Which quotation statuses, equipment brands, capacities and proposal values dominate?
- What was billed, what GST is on the selected invoices, and what cash was actually received?
- Which customer invoices remain unpaid and in which receivable ageing band?
- What refunds/credit notes/opening records are recorded, and what milestones fall due?
- How many projects are in each stage, what capacity is assigned, and how old is the recorded stage?
- What are survey outcomes, work hours, reported progress, QA outcomes and customer ratings?
- What warranties/AMC contracts are due, and what service visits remain unresolved?
- What subsidy is expected versus credited, what rejections occur, and where are loan applications by lender/stage?
- What stock is available/reserved, which brands hold value, which vendors supply it and which thresholds are breached?
- Which tasks, integration events and welcome emails have which status?

## Custom queries

Dataset/columns; summary or detailed records; independent date basis; explicit inclusive start/end dates; shortcuts; up to two groupings; day/week/month/quarter/year buckets; numeric bucket size; up to six count/sum/average/minimum/maximum/distinct measures; up to 15 typed conditions; AND/OR matching; sorting; record pagination; row/chart drill-through; personal saved report definitions.

Conditions support equals, not equal, contains, numeric/date comparisons, blank/not blank and a bounded list of values. SQL identifiers, tables, aggregate functions and operations are server allowlisted. Values are bound parameters. There is no arbitrary SQL entry.

## Visualisation catalogue

18 choices: column, horizontal bar, stacked column, 100% stacked, line, step line, area, stacked area, pie, doughnut, scatter, bubble, radar, radial bar, treemap, funnel, combined column/line and two-dimensional heatmap. Incompatible views explain the required measures/groups. Charts display the first 100 returned groups with a visible notice; summary previews support 1,000 groups. Pie-like visuals reject negative measures. A funnel is a category-size view, not a historical conversion model. Only comparable units should be stacked.

## Exports

CSV, Excel, company-branded multipage landscape PDF and chart PNG. Data exports rerun the last generated query with current permissions and identical filters. PDF includes company identity/logo, scope, date basis, conditions, measures, a chart where available, repeated table headers and company/page-number footers. Wide detail reports split into column bands; long cell content continues across pages. Excel includes a separate criteria sheet. CSV/Excel string cells guard spreadsheet formula injection. Exports are bounded to 10,000 rows and require narrower filters above that; they do not silently truncate. Saved reports store definitions per user, maximum 100.

## Metric definitions and limits

Quotation/proposal value is not cash revenue. Invoices include selected statuses; for issued billing exclude drafts/cancellations. Existing Billing & GST is retained for reconciled tax reporting and credit-note treatment. Invoice receipts, refunds, subsidy credits and loan disbursements remain separate datasets. Expected subsidy is not an actual receipt. No profit/margin claim is made without a complete cost ledger. Project stage age uses stage_updated_at. Record date filters refer to the date field explicitly selected; all-time overview cards show their basis.

## Permissions

The explorer validates the current active database role on every request. Company admins access company datasets. Managers access self/team-linked records; company-global catalogues/inventory reports are not offered to managers by this explorer. Existing role-specific reports and billing access remain in their existing modules. Saved definitions cannot be read/deleted by another user. Sensitive tokens, passwords, bank account numbers, signatures, private URLs and raw JSON payloads are excluded. The current tenant database supplies the query; a client cannot choose a database/table in the request.

## Verification evidence

- Unit query-compiler tests: safe fields, binding/injection, numeric/date validation, grouping limits, manager scope and selected-column sorting.
- Isolated MySQL/API fixture: 14 checks for known totals, date range, deleted/test exclusion, OR filter scoping, receipt parent scoping, export parity, fresh role resolution and saved-report ownership.
- SELECT-only live-schema checks: 39 summary/detail datasets on each of Digiink and Amprisia.
- SELECT-only preset checks: 146 template executions across the two tenants.
- Browser fixtures: 390/768/1440 widths; overview, template search, generation, drill-down, saved reports, graph selector, CSV/XLSX/PDF/PNG downloads.

## Research references

- https://www.metabase.com/docs/latest/questions/query-builder/editor — dataset/filter/group/measure/visualise pattern.
- https://www.metabase.com/docs/latest/dashboards/interactive — report drill-through and contextual filters.
- https://recharts.github.io/en-US/api/ — chart types and rendering APIs already used by the application stack.
