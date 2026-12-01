# Quotation BOM review: Phase 3

Implemented locally in both Create and Edit:

- BOM review columns: serial, equipment, specification, unit, quantity, make, Include in PDF and remove action.
- Prefill structure, panels and inverter only from entered equipment details. No silent standard equipment rows.
- Add custom equipment and explicitly add standard inclusions. Standard inclusions start as editable notes without quantities or makes.
- Refresh structure/panels/inverter from current specifications explicitly, preserving other rows.
- Summary of entered system capacity, panel count × wattage / total kWp, and independent inverter capacity.
- Final approval checkbox; Create action labelled Confirm and generate, Edit action Confirm and generate revision. Draft save remains available.
- Approval binds the exact equipment fields, ordered BOM rows and inclusion flags. Edits invalidate the approval.
- Backend validates units, quantities, panel count consistency and limits; saves BOM and confirmation with quotation and existing revision snapshot flow. Quick draft issuing checks the saved approval. Duplication preserves editable rows but requires new approval.

Production frontend build and backend syntax checks performed; no functional tests or VPS deployment in this phase.

PDF integration is Phase 5: the current PDF renderer has not yet been switched to saved BOM rows. The stored Include in PDF flags will be consumed in that phase. Pricing/HSN alignment remains Phase 4.
