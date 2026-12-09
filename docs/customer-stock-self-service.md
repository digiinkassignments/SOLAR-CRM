# Customers and Stock Management

Implemented against the developer spec dated 9 December 2026. Meta/AiSensy is outside this change.

## Client workflow

- Finance: open Customers > All Customers. The company-wide directory keeps the existing filters, balance and refund cards. Owner/team restrictions do not apply to Finance; Managers retain own/team access.
- Customer deletion: use Delete customer on a card/row or customer detail. Confirm Delete. The dialog warns about an open project or outstanding balance without blocking deletion. No name/reason/export is required.
- Recycle bin: Super Admin can restore within 30 days or permanently remove recovery access. Invoices, payments, projects, loans, subsidy trackers and Won leads stay in place. Deleted customers remain as accounting tombstones so foreign keys and totals remain valid. Existing encrypted deep archives still use their legacy restore path.
- Stock IN/OUT: search Customer / Site Name by name or phone. Pick a customer; the first 20 results can be extended with Load more. A single linked project fills Project / Lead Code; it remains editable. Leave the customer empty for internal/vendor/damage entries. Existing typed names stay visible.
- Transactions: Details is available to readers; Super Admin and Finance additionally see Edit. The popup allows item, type, quantity, price, date/time, customer, vendor, invoice, project/reference and remarks corrections. Transaction number and original creator cannot change. Quantity 0 neutralizes an entry when later stock permits it.
- Edited entries display an Edited chip. Details shows old/new values, editor, time and optional note. Transactions and correction history have no delete/edit-history write endpoints.

## Server behavior

Customer deletion changes only the customer status and recycle/audit metadata. Linked document labels use Customer deleted without rewriting financial source names. Normal customer updates cannot use recycle statuses. Expiry removes recovery access, retaining accounting references.

Stock edits lock both affected item rows in ID order, use an optimistic edit version, and replay each ledger in created_at/id order inside one database transaction. A historical negative-stock result rolls back the complete correction and history insert. Stock creation and existing-item bulk additions use the same locking path. Current stock and valuation continue using the existing latest transaction price policy.

Schemas are tenant-local and ensured lazily: stock_transactions.customer_id/edit_version, stock_ledger_baselines, stock_transaction_edits; customer status supports Active/Inactive plus internal Archived/Deleted tombstones. New custom statuses are rejected by normal customer editing.

## Verification

- Focused customer/ledger/portal tests: node --test solar_crm_backend/tests/customerNavigation.test.js solar_crm_backend/tests/customerWorkspace.test.js solar_crm_backend/tests/customerCollections.test.js solar_crm_backend/tests/customerLedgerRefund.test.js solar_crm_backend/tests/portalRoles.test.js
- Isolated SQL integration: RUN_CUSTOMER_STOCK_QA=1 and QA_ENV_PATH, then tests/integration/customerStock.mysql.cjs. Clones schema only and drops its unique qa_customer_stock_* database in finally. Never run against a production DB as its working database.
- UI: scripts/customer-stock-ui.cjs uses the CustomerStockUi fixture on a local Vite server at port 4198, mocked API responses, and 390/1440 px viewports.
- Production frontend: npm --prefix solar_crm_frontend run build.

Deployed to the VPS on 9 December 2026 after explicit user approval. The 37 isolated SQL checks also passed on the VPS. Backup: /var/backups/solar-crm/customer-stock-1796825814 (source, previous frontend and 14 tenant database dumps). Three live site roots returned HTTP 200; Customers/Stock APIs correctly returned 401 without authentication. All eight PM2 apps remained online; only solar-crm-backend was restarted. AiSensy and lead controller source hashes were unchanged.
