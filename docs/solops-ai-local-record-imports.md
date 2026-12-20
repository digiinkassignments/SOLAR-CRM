# Local customer and inventory spreadsheet imports

18 December 2026. Web/PWA only. No file contents, attached rows or local action schemas are disclosed to Gemini.

The existing attachment dialog now selects Leads, Customers or Inventory catalogue. CSV/XLSX parsing stays on the device, with a 5 MB and 1,000-row file limit. Unknown populated columns, repeated mapped headers and invalid numeric values are rejected. The dialog displays the reviewed row values, errors and explicit confirmation requirements. Finance starts on Customers and cannot select Leads.

## Customers

`customer_attachment_import` is local-only and calls the existing `/api/customers/bulk-import` service with its native request-key idempotency. Batches contain up to 100 contact rows. Name, mobile number and customer type are explicit; optional contact fields use fixed CRM field names. Opening balances and other financial spreadsheet columns are deliberately not accepted by this attachment adapter. The original customer import screen remains available for that wider financial workflow.

Preview calls the actual source `/bulk-import/preview`; it retains its email/mobile validation and duplicate detection. Manager rows must select an active salesperson in that manager's team. Applying uses the existing phone locks, transaction, duplicate skips, source role checks and persisted batch outcome. No customer is created at preview or prepare time.

## Inventory

`stock_attachment_row_create` is local-only and calls the existing item-create/FIFO opening service. The device queues batches of 25 rows, and the user selects and explicitly confirms one row at a time. Selecting the next row never executes it automatically. Required columns are existing category ID, name, unit, unit price, GST rate, minimum stock, reorder level and opening quantity. No category or economic input is invented by the adapter.

Existing item codes and barcodes are identified before prepare and checked again by the action access hook before confirmation. The adapter creates new items; it does not use the legacy bulk importer, which may update/reactivate an existing item and add quantity. Changes to existing inventory remain the existing edit/stock transaction workflows. An uncertain create cannot be automatically replayed. The source item-code unique key remains authoritative under races; the legacy barcode column is not unique and an ordinary concurrent source edit can still introduce a repeated barcode after the local preflight. No unrelated stock schema/rules were changed.

## Verification

The first actual isolated API run passed **225 assertions**, including **18 new import assertions**: actual customer batch persistence and duplicate skip, invalid email/financial columns/roles/limits, actual inventory item and opening FIFO persistence, duplicate/category/GST/limit protections. The callback subsequently adds two actual agent-provider-boundary checks for pending and completed local import rows, producing 20 import assertions when rerun in the coordinated suite. Do not treat the later two as verified until that suite passes.

Browser verification passed **20 checks** at widths 390 and 1440, using the actual CSV parser and mocked CRM APIs. It verifies customer payload shape, no execution at preview, selected single stock row with explicit zero quantity, no provider message requests and no horizontal overflow. This is separate from real backend execution. Evidence: `.tmp/solops-ai/local-record-import-ui.log` and `.tmp/solops-ai/local-record-import-actual.json`.
