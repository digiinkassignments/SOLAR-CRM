# Web billing template restoration and Phase 7 release

Released 27 November 2026. Backup: `/var/www/solar_crm/backups/web-template-restore-20261127-144818`.

- Restored the earlier CAPEX / Techno-Commercial quotation offer layout from the preserved template backup: scope, equipment specifications, detailed commercial schedule, commercial terms, payment schedule, bank details and acceptance.
- Kept saved customer-type GST rules, non-GST tax-field hiding and informational subsidy behavior. Company header, footer and banking details continue to come from Settings.
- Removed the forced page before system specifications. Tables flow across pages and the footer is drawn once per page.
- Released the local project tax-invoice PDF renderer. Invoice preview, print and download now use the same renderer; quotation preview/download also share their restored renderer.
- Added a bounded logo conversion timeout so a failed remote logo cannot leave the invoice PDF pending indefinitely.
- Released the pending Phase 7 manual-opening guard: manual amounts must be final; explicit base plus GST amounts belong to bulk import.
- Kept the already deployed public quotation share text, avoiding an unrelated local share-message rewrite.

`WEB_BILLING_RELEASE_MANIFEST.json` records source and compiled asset hashes. The eight targeted source files and all 27 released compiled files were matched byte-for-byte locally and on VPS. Local previous compiled build is preserved in `.tmp/web-template-release/local-dist-before-release`. Other local uncommitted work was not published wholesale. Rebuilding the entire working tree may include that other pending work; the synchronized dist is the exact released artifact.

Per user instruction, no functional/UI/acceptance test suites were run for this restoration. Only the production build, release checksums and deployment availability checks were performed. Backend online; website HTTP 200; unauthenticated protected invoices API HTTP 401. No financial record migration was included.
