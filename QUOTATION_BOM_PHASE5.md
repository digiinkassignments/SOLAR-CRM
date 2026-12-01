# Saved quotation PDF and preview: Phase 5

- Shared renderer reads only saved BOM rows marked Include in PDF; no generated equipment list from system capacity or commercial lines.
- Panels use saved Nos/count, saved panel wattage and calculated panel total. Inverters use the saved actual inverter capacity. Invalid panel/structure data blocks rendering rather than guessing.
- Structure uses saved Set/LS and quantity. Empty make/unit/quantity is shown as a dash; optional standard inclusions remain without invented quantities.
- Removed hardcoded cables/boxes/earthing/meters and default makes/specifications.
- Saved turnkey snapshot renders one commercial package with the authoritative saved quotation total. Equipment scope adds no extra price. Legacy quotes retain saved commercial lines when no turnkey snapshot exists.
- HSN/SAC shown only for GST documents, from saved scope; rendering never fetches current classification Settings.
- No capacity mismatch, ratio or phase warnings in the PDF.
- Public preview and download already use the same `createSolarQuotationPdf`; both now use this saved scope helper. Company identity and bank information continue through existing Settings inputs.
- Legacy quotations with no saved BOM show an explicit missing equipment schedule note; equipment is not reconstructed from guesses.
- Preview logo fetch now has a bounded timeout.

Frontend production build checked. Functional/visual testing left to user. Not deployed to VPS in this phase.
