# SolOps AI web/PWA attachments

Current scope (18 December 2026): web frontend, responsive installed PWA and backend. Leave Flutter/native implementation unchanged; no native tests/builds are required for this work. See [PWA scope](iphone-pwa.md).

## Private document and evidence uploads

The web assistant can upload explicitly selected PDF/JPEG/PNG/WebP evidence through existing private survey or own field-draft upload services. The user selects the real record and evidence category before upload. The 8 MB limit, content validation, source authorization, draft-state rules and duplicate protections remain enforced. File bytes are not disclosed to Gemini. Uploading does not complete a survey, approve evidence or bypass a workflow gate.

Uncertain network/5xx/408 outcomes clear the selected file and require checking the source record before selecting again; no automatic replay occurs. The current evidence browser suite passes 14 checks at 390/1440px using real multipart bodies and mocked source APIs. Actual source authorization and state checks are covered separately in the 156-assertion isolated HTTP run.

## Lead spreadsheet imports

The web panel provides **Attach lead spreadsheet** for Administrator/Manager while company actions are enabled and not read-only. CSV and XLSX up to 5 MB/1,000 parsed rows are read with the existing browser XLSX dependency. Only the first sheet is accepted. Header aliases Name/Phone/Mobile map to customer_name/mobile_number; other supported headers use CRM field names. Unknown populated columns are rejected, not silently forwarded.

Select and check each batch of at most 100 rows. The server verifies conversation ownership, role and strict row schemas, then calls the existing duplicateImport.preview service. Invalid rows block preparation. Preparation creates the ordinary exact-hash, expiring, single-use action; no records are written until explicit confirmation. Existing source business/duplicate checks run again at execution. Existing normalized phone duplicates are skipped. Other duplicate modes are deliberately unavailable in this first attachment flow; no override reason is fabricated.

The 128th internal registry entry, lead_attachment_import, is **localOnly**. It is omitted from provider declarations, model-call allowlists, workflow step enums, pending-form context and execution-ledger context. File bytes are never uploaded to Gemini; reviewed JSON rows are sent only to the current CRM tenant. Files are not stored as evidence. An explicit typed user message can still contain personal information; production disclosure gating remains mandatory.

Actual API acceptance: nine additional assertions in the 46-check solopsAiApi.mysql.cjs run verify source duplicate preview, owner denial, unknown privileged columns, no write before confirmation, actual one-row insertion plus duplicate skip, exact persisted count, replay prevention and exclusion from model declarations. Browser acceptance: eight checks at 390/1440 pixels with actual CSV and XLSX parsing, API mocks and zero provider messages. Current focused unit/security/contracts: 153 passed. Frontend scoped lint passed and production build passed with the existing chunk warning.

The spreadsheet flow is separate from private document/evidence upload above. Custom header mapping, later-batch automatic progress, update/create-anyway duplicate modes and other module imports remain open. Native work is outside the current scope. Large files are bounded, but compressed workbook expansion is not yet isolated in a Web Worker; browser parsing performance requires further acceptance before increasing limits.
