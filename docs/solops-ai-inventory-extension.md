# SolOps AI inventory operation extension

17 December 2026. Local synthetic acceptance; no production migration, deployment or external provider disclosure.

`services/solopsAi/inventoryTools.js` declares seven adapters to existing mounted handlers:

| Tool | Existing operation | Roles | Confirmation |
|---|---|---|---|
| stock_item_create | POST /api/stock/items | Admin, Manager, Finance | Required; opening quantity creates the existing FIFO source ledger |
| stock_item_update | PUT /api/stock/items/:id | Admin, Manager, Finance | Required; snapshots stock_item_get; quantity and reservation edits excluded |
| stock_alert_resolve | PUT /api/stock/alerts/:id/resolve | Admin, Manager, Finance | Required; snapshots the current alerts response |
| stock_opening_rate_update | PUT /api/stock/items/:id/opening-rate | Admin, Finance | Required and attested; existing previous-rate concurrency check and FIFO rebuild |
| stock_barcode_lookup | GET /api/stock/items/barcode/:code | Admin, Manager, Sales, Finance | Read only; exact code, one actual item |
| stock_customer_lookup | GET /api/stock/customers | Admin, Manager, Sales, Finance | Read only; actual source limit 20, offset paging, excludes archived/deleted |
| stock_quick_scan_in | POST /api/stock/quick-scan-in | Admin, Manager, Finance | Required and attested; positive whole quantity, fixed purchase reference |

No separate category create/update route exists in the mounted stock router. The existing category reader is reused; no fictional category mutation was added. The existing stock_valuation already invokes GET /api/stock/report, so another report alias would duplicate the same source operation. Image/file fields, arbitrary specification objects, bulk import and deletion are excluded from these adapters. Catalog fields are typed and bounded; financial inventory changes retain the source handlers and audited transactions. The current create handler treats explicitly supplied zero GST/threshold values as defaults; the create adapter therefore requires positive values when these optional fields are supplied, avoiding silent changes. The update adapter accepts zero where the source preserves it.

The dedicated `tests/integration/solopsAiInventory.mysql.cjs` creates and drops only a unique `qa_solops_inventory_*` database on localhost:3317. It mounts real authentication, portal restrictions and stock handlers and calls them through the AI executor's actual loopback transport. Tests include persisted catalog edits, initial ledger creation, opening-rate optimistic rejection, barcode receipt, actual alert resolution, bounded all-customer lookup and role/schema rejection. It does not call Gemini or send provider messages. Runtime registry count is not used to certify earlier 111/120-tool reports.

**Verification: 34 checks passed, all seven tools reached successful actual source handlers, Node process exit 0.** Evidence: `.tmp/solops-ai/inventory-extension-execution.json`, `inventory-extension.log` and `inventory-extension-exit.json`. The run also positively verified Finance opening-rate authorization through the real portal middleware, rejected a Manager opening-rate change and a Sales catalog mutation, rejected a stale opening rate and fractional receipt quantity, and excluded an archived customer from two bounded lookup pages.

The alert test exposed a source false-success bug: resolving a nonexistent ID ignored the update affected-row count. The narrowly scoped fix in `models/stockModel.js` returns 404 for zero affected rows, and `controllers/stockController.js` preserves that status. Valid resolution and actor audit still pass. The actual executor now receives a rejection for the nonexistent alert rather than claiming a completed operation.

No live inference or provider-schema compatibility is claimed for these additions. New metadata remains local until separately approved for provider compatibility tests.
