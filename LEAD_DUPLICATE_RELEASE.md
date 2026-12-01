# Lead and customer duplicate checking

## Behaviour

- Manual lead/customer create and phone edits use the same tenant-local backend rule.
- Name lookup: 3 characters, 300 ms frontend debounce, case-insensitive contains matching, 5 results and a total count. Name suggestions always mask phone numbers and never block creation.
- Indian mobile formats normalize +91, leading 0, spaces and punctuation; invalid or overlong numbers are rejected rather than silently truncated. Primary and alternate numbers are searched across leads, customers and projects.
- Linked lead/customer/project records are grouped. Editing excludes the current record and its linked group. Unchanged phone details do not force a new override when editing other fields.
- A 409 DUPLICATE_RECORD response is the authoritative save-time conflict. Sales/Manager/Finance overrides need a selected reason; Admin reason is optional. Other requires remarks. Links, timeline notes, audit and original-owner notification are stored.
- Lost/Not Interested leads can reopen using the existing atomic follow-up endpoint with a mandatory next action, date and exact time.
- Lead imports offer Skip / Update existing / Create anyway, with server preview and within-file matching. Updates retain assignment, status and financial fields. Customer imports retain their skip-duplicates behaviour with cross-workspace matching.
- Meta/Google intake and Indian WhatsApp enquiries are idempotent by provider event ID and phone. Repeat enquiries add activity to an existing record and notify its owner. The shared intake service supports future website-form callers; no tenant website-lead form currently exists to connect. Live provider credentials/accounts are still client-configured.
- Possible duplicate badges and original-record links are available on web and mobile profiles. Admin web has the duplicate report and lead-merge action. Mobile bulk import, reports and builders remain intentionally outside app scope.

## Data and security

- Non-unique indexed stored generated phone columns stay synchronized even with legacy insert/update paths. Migration 030 initializes all tenant databases; runtime ensure supports newly provisioned tenants.
- Named locks are hashed with the tenant database and normalized phone, shared by manual create/edit, lead/customer import and provider intake. They use one leased connection per request to avoid exhausting the five-connection tenant pool. Customer code allocation also holds a code lock. Transaction deadlocks retry only after rollback.
- Existing role scopes remain authoritative. A duplicate warning does not grant access to another team record. Search is authenticated and rate-limited; unauthorized phones are masked. Merge/report are Admin-only.
- Lead merge moves related lead_id records and keeps timeline, notes and uploaded files. The newer lead is soft-deleted. Separate customer accounts and relational conflicts reject/roll back the merge; customer/financial account consolidation is intentionally not automatic.
- Duplicate reasons and audits participate in customer recycle/archive/purge. Generated columns are omitted from restore insert statements.

## Verification

- 26 real MySQL/HTTP integration scenarios passed in a disposable schema-only test database. No production customers/leads were created, merged or deleted for testing.
- 38 focused Node tests passed (duplicate rules, provider webhooks, sales workflow, Manager scope, portal roles and customer financial/import regressions).
- 54 Flutter tests passed; Flutter analyzer reports no issues.
- Web production build passed. Desktop (1440 px) and mobile (390 px) browser scenarios verified duplicate dialogs, preserved form input and reason-based override without overflow.
- Integration runner: solar_crm_backend/tests/integration/duplicateRecords.mysql.cjs. It requires CRM_DUPLICATE_TEST_RUN=isolated, CRM_DUPLICATE_TEST_DATABASE=crm_duplicate_test_<digits>, an isolated backend/filesystem copy and empty schema-copy tables. Do not run against tenant databases.

## Release

- Deployed on 20 November 2026 to all three tenant databases.
- Backup: /var/www/solar_crm/backups/lead-duplicates-20261120-094111.
- 32 read-only live API checks across 13 active tenant-role sessions passed, including all six canonical roles, unauthenticated access and cross-tenant denial. No 500 responses.
- Public tenant lead/customer pages serve the new index-DC1j2wLP.js bundle. Previous assets and the live webmanifest were preserved.
- No production customer/lead/refund/deletion writes were made for verification.
- Mobile source is ready for a fresh flutter run; no production APK download link was added.

