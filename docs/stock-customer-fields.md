# Stock customer fields

Stock IN purchases use vendor and bill fields only. Customer returns use optional customer and project fields. Stock OUT project dispatch and lead samples use optional customer and project fields. Adjustments, damage and vendor returns carry neither customer nor vendor fields. Create and correction APIs clear inapplicable fields, including project IDs; old records are not migrated.

The existing authenticated stock customer lookup returns all active company customers, independent of owner/team, with 20 matches per page. Search accepts name or phone. A single active project autofills its code; users may override or clear it. New entries accept customer IDs from the dropdown, never free names. Existing transaction/detail joins resolve current customer names; historical typed text remains untouched.

Validation: node --test solar_crm_backend/tests/stockReferenceFields.test.js solar_crm_backend/tests/stockFifo.test.js. Browser checks: scripts/stock-reference-ui.cjs against Vite port 4201. Isolated database checks: RUN_FIFO_QA=1 node tests/integration/stockReferenceFields.mysql.cjs (requires disposable-schema privileges and QA_ENV_PATH). No live records are seeded by these checks.
