# Customer ledger, refunds and recycle bin

## Ledger rules

The backend customer ledger is authoritative for web and mobile.

`balance = contract total - total received + refunds paid`

- Contract total uses invoice gross totals plus the customer's opening contract record.
- Received uses invoice receipts, opening receipts and actual loan disbursements.
- Loan sanctions are informational; subsidy is excluded entirely.
- Negative balances are shown as **Refund due**, never as settled.
- Refunds are outgoing records, not transfers executed by the CRM.
- Refund writes require a valid date/mode, enforce the current available refundable excess, lock the customer and use an idempotent request key.
- Opening records represent additional historical amounts. Do not re-enter those same historical receipts/disbursements as new receipts, invoices or loans. Invoice receipts and loan disbursements must also represent distinct funds; do not record a lender disbursement a second time as a manual invoice receipt.

## Import

CSV and XLSX templates add Loan Sanctioned Amount, Loan Disbursed Amount, Refund Paid Amount, Refund Date, Refund Mode and Refund Reference. Excel date cells are normalized; CSV refund dates use YYYY-MM-DD.

Overpayment creates a warning rather than a rejected row. The server derives refund due and returns warning/error reasons and refund totals for preview/results. Refund paid above the refundable excess is rejected. Imported refunds do not invoke messaging services.

## Customer deletion

Only Admins and Managers can delete/restore; Managers are restricted to their team and their own recycle entries. Finance may export/read customer financial data and record refunds, but cannot delete or restore.

1. GET delete-preview resolves the dependency graph using known relationships and database foreign-key metadata. It includes linked records, files and stock transactions.
2. Export CSV or ZIP before deletion. ZIP includes records and available local files, with a 100 MB cap.
3. DELETE requires the exact current customer name, a non-empty reason and an unchanged signed preview token.
4. Records leave the active tables transactionally. Uploaded files move to private quarantine. Shared file references block deletion instead of removing another record's file.
5. Stock rows remain; linked customer references/personal text are detached, with no quantity changes or reversal stock entries.
6. Restore within 30 days reinstates original records, links and files. File/identity conflicts fail safely instead of overwriting existing records.
7. The hourly job at minute 17 permanently removes expired archives/files, retaining only customer ID, deleting user ID, deletion time and counts in `customer_deletion_audit`.

Archive snapshots and recovery journals are AES-256-GCM encrypted, stored outside the public uploads directory. Reasons and all customer personal data are removed with the archive. Customer codes in the bin are reserved against sequential code reuse until restore/purge.

## Operations

- Keep `CUSTOMER_RECYCLE_KEY` stable and private. Production config should use a dedicated key; development may fall back to JWT_SECRET. Rotating the key before archives expire prevents decryption/restore.
- Include the private quarantine folder and its encryption key in any intentional disaster-recovery procedure; apply an explicit retention policy to external backups too.
- Scheduler implementation: `services/customerRecycleCron.js`. It iterates tenant pools and retries failures on the next hourly run.
- A recovery journal handles process interruption before archive commit. Recovery checks journals older than an hour and restores files for transactions that did not commit.
- `customer_recycle` stores the 30-day encrypted recoverable state. It is removed on successful restore or permanent purge.
- Android exports use the system document picker; iOS uses the native share/save sheet. No broad filesystem permission is required.

## Verification

Backend unit tests cover cent-accurate refund arithmetic, imports, permissions and encryption. The isolated VPS database test covers actual archive/restore/purge, private/public file moves, stock preservation and ZIP integrity without deleting production customers. Mobile tests cover signed balances and required deletion confirmation. Browser checks cover Admin/Finance at desktop and mobile widths.

## Release verification - 20 November 2026

- Published to the shared production web/backend, covering both active tenant domains; third tenant schema also migrated.
- Backup: `/var/www/solar_crm/backups/customer-lifecycle-20261120-082007`.
- Existing public web manifest retained; old hashed web assets retained for active sessions.
- Feature-focused backend tests: 33 passed.
- Full mobile suite: 52 passed; Flutter analysis clean; Android debug APK compiled successfully.
- Browser: Admin and Finance customer/refund/delete/import UI checked at 1440px and 390px, with no page errors or page-width overflow.
- Isolated database integration: 19 scenarios passed, including injected transaction failure with file rollback, shared-file denial, expiry, idempotent refunds and ZIP integrity.
- Live verification: 48 requests across available tenant roles, no 500s; six ledger arithmetic checks passed. Zero production customer deletions or refund writes were performed by verification.
- Both public tenant pages serve the new index/bundle successfully.
- Broader backend suite: 123 passed, 11 skipped, 2 failed in the existing `fieldWorkflow.test.js` expectations for work_log/forms and field review lifecycle. Those field workflow implementation files were unchanged by this release; this release does not claim the entire pre-existing CRM suite is green.
- Native Android file saving compiled; actual camera/device/save-picker interaction and iOS compilation were not performed here. Run a fresh `flutter run` to include native export handlers.
