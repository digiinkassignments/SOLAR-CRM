# Stock FIFO lots

Each receipt creates a rate-specific lot. Stock OUT uses oldest receipts first, or one explicitly selected lot. The issue stores its quantity/rate breakdown and exact total cost; stock valuation sums the remaining lots. Project-coded issues appear in project material cost and the valuation report. Customer quotation prices are unchanged.

Historical edits replay affected item ledgers under database locks in one transaction. Invalid quantities, insufficient pinned lots, or impossible dates roll back the whole edit. Receipt quantity cannot fall below already issued units. Existing correction permissions remain unchanged.

Existing history is migrated idempotently. Unrecorded opening stock becomes the oldest lot using the last known receipt rate. An unknown rate stays unrecorded and contributes zero cost until an authorised user records it. Opening-rate corrections retain an edit history.

Verification: 10 pure replay tests (including 272 conservation scenarios), 41 isolated MySQL/API checks, 37 existing customer/stock regression checks, desktop/mobile browser checks, and production build. Production preflight replay checked 14 tenants, 160 items and 119 events without physical-balance mismatches.

Deploy with tenant database and source backups, pause the CRM backend during migration, initialise each tenant, publish the frontend build and restart. Keep database backups for recovery; source rollback does not automatically restore databases.
