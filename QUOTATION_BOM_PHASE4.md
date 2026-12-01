# Quotation pricing and classification: Phase 4

Implemented locally:

- Option A: a saved turnkey selling-price snapshot (one System), linked to the same reviewed BOM and equipment capacities. Existing price calculation inputs feed the single total; BOM scope does not add charges.
- `pricing_scope_json` stores the turnkey price, base/discount/GST/final totals, system/panel/inverter capacities, reviewed equipment scope and classification approval metadata. Creation, revision and draft issuing populate it.
- Removed 8443 default and placeholder from Create quotation. No suggested tax code is automatically activated.
- Settings → Sales workflow → Quotation equipment warnings now includes equipment-wise HSN/SAC configuration: panels, inverter, structure, cables, boxes, earthing, meters, installation, turnkey package and other.
- Super Admin acknowledgement and approval reference required for classification changes. Actor/time and old/new code audit stored; configuration and audit saved transactionally.
- BOM categories support installation. Apply approved codes explicitly in review; classification participates in BOM confirmation. Changed/unapproved classification is rejected for included taxable BOM lines. Missing approved codes stay blank.
- Turnkey pricing has an explicit Apply approved code action for a single package price line; independent component classifications are not blindly replaced.
- Non-GST BOM review hides the code column and code action.
- Existing historical quotations are not bulk rewritten. Changes are saved only on explicit quotation writes.

Checks: frontend production build and backend syntax passed. Functional testing left to user; no VPS deployment.

PDF output switches to this saved pricing/scope snapshot in Phase 5. The existing PDF renderer is unchanged in this phase.
