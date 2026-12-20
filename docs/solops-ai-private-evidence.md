# Web and PWA private evidence

Evidence is an explicit user action in the AI panel. File bytes, names, previews and the private evidence list are never passed into model messages, registered provider tools or provider results. Existing CSV/XLSX lead import remains a separate action.

The existing survey and field-work paths continue to own their current permissions and draft/review restrictions. The new general evidence list supports numeric customer, project, loan and subsidy application IDs. It stores private evidence separately; it does **not** populate legacy public-upload document URLs, certify a document, record a GPS location, finish an inspection or move a stage. Users must still perform any required source-module verification.

Supported general evidence roles are deliberately conservative:

| Destination | Supported role and scope |
| --- | --- |
| Customer | Super Admin only; undeleted company customer |
| Project | Super Admin, Manager, Engineer; Manager/Engineer use the existing field-work resource scope |
| Loan | Super Admin, Manager, Application Manager; Manager uses the existing lead/customer scope |
| Subsidy application | Super Admin and Application Manager, matching tracker edit roles |

The customer role subset and project Application Manager support remain limitations; users retain their existing original module workflows. List/download recheck the same scope. Root AI middleware separately checks the current session, current company role, plan and enabled AI access. Upload additionally requires actions enabled and read-only mode off.

Files accept actual PDF/JPEG/PNG/WebP signatures, at most 8 MB each; photo categories do not accept PDF. Local image preview is provided before explicit upload. Filenames are not treated as a format proof. Files are held outside public uploads, partitioned by tenant, with random stored names and authenticated download using `private, no-store` and `nosniff`. The client revokes image URLs, clears selected files when the destination changes and does not replay an uncertain upload.

General evidence is deduplicated by SHA-256 **within this new evidence store and destination**, not against historical files in legacy stores. A destination row lock serializes duplicate/capacity checks, at most 100 files per record. Scope is rechecked against the transaction after the row lock. In-flight uploads are bounded to two per tenant and eight per server process. Definitive pre-commit failures remove new files. An uncertain commit retains the file so a possibly committed record does not point to a deleted file; users check the record before retrying. The UI provides an authenticated saved-file list and download control.

Deployment requires the additive ninth AI table, `solops_ai_attachments`, via the reviewed explicit schema initializer. Ordinary production requests only probe; they do not create this table. Keep the private directory writable only by the application account. No migration or deployment was performed for this change.

Verification: `tests/integration/solopsAiAttachments.mysql.cjs` executes isolated local HTTP + MySQL + filesystem checks; its identities are fixture-injected, so it is not a real-session acceptance certificate. `scripts/solops-ai-evidence-ui.cjs` verifies responsive web UI and real multipart requests against a mocked upload API. Coordinated actual-session tests remain separate evidence.
