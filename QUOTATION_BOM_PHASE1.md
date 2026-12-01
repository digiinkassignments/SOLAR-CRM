# Quotation equipment: Phase 1

Pricing decision: Option A, turnkey price with a separate equipment scope.

Implemented locally:

- Shared Create/Edit inputs for panel model, Wp, count, DCR, inverter model, actual kW and phase, structure remarks.
- Brand and system configuration fields retained. Structure choices include GI hot-dip, Aluminium, Elevated and Other; legacy edit values remain selectable.
- Derived panel total displayed from explicit count and Wp.
- Removed hidden 550 W count calculation and automatic inverter/system capacity copying from Create, Edit and backend creation.
- Equipment service validates and persists independent values. Blank values remain unspecified, not guessed.
- Additive schema preparation before the write transaction; existing equipment columns made nullable and defaults removed without changing historical row values.
- Additional fields copied on quotation duplication; existing revision snapshots include the new columns automatically.

Validation: backend syntax checks and frontend production build passed. Functional testing left to user as requested. No VPS deployment performed for this phase.

Remaining later phases: count suggestions/confirmation, ratio warnings, editable BOM review, HSN defaults, saved-BOM PDF rendering, historical mismatch report. Existing PDF still uses the previous equipment rendering until the PDF phase.
