# Quotation BOM revisions, audit and historical review: Phase 6

Implemented locally:

- Append-only equipment/BOM snapshots keyed by quotation and revision, with SHA-256, capture actor/time and old/new field changes.
- Existing quotation revision transaction captures the pre-edit baseline and new revision atomically. Captured equipment revisions are never overwritten, including when the existing approval flow updates financial revision metadata.
- Draft issuing preserves the draft baseline, creates a fresh revision/public token and captures the issued snapshot within the same transaction.
- History dialog includes BOM audit, changed fields, actor, timestamp, hash and a clear distinction between capture time and historical issue time.
- Quotations list includes Old quotations: equipment data review. Server-side permission scope restricts Admin/Manager/Sales/Finance results appropriately.
- Read-only cursor scan of 100 records at a time; counters distinguish scanned records from flagged results. Loaded report CSV export is labelled accordingly.
- Flags include missing original reviewed BOM/wattage/inverter capacity, invalid data, panel count/unit mismatch, suspicious structure quantity, unconfirmed capacity mismatch, invoice-text inverter rating mismatch, legacy 8443 and pricing/scope total mismatch.
- Missing historical inputs are explicitly marked for manual review; report does not invent original counts or automatically change quotations. Existing older full revision snapshots remain accessible; no historical audit events are fabricated.

Validation: backend syntax checks and frontend production build passed. No functional testing or VPS deployment performed in this phase.
