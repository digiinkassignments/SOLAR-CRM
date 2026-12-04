# Ten-second lead Undo and conversational CRM actions

## Delete and Undo
The single-lead delete dialog performs its existing permission-scoped linked-record check, then schedules deletion using an actor/tenant-bound UUID. The lead is hidden immediately, with a server-defined 10-second Undo deadline. Undo restores the same record and history; it does not recreate a second lead. The window is server-enforced, and the UI uses elapsed time rather than the user's wall clock.

Pending actions are stored in the tenant database, so reloads can recover the remaining window and server restarts do not abandon deletions. A per-request timer finalizes normally after the deadline; a 15-second worker recovers due requests after an interruption. Finalization locks the action and lead, rechecks current actor/team access and linked records, and deletes through the existing transactional cleanup. If protection changed, it cancels deletion and restores the lead. Undo and finalization are serialized and retries reuse the same action. Reminder/outbox jobs are deferred through the Undo window so a temporary hidden lead does not supersede pending reminders. Lifecycle audit records remain.

This feature applies to the single-lead delete UI. Existing bulk and other-module deletion flows were not silently changed. Protected business links continue to block permanent deletion. Messages or jobs already sending before deletion cannot be recalled.

## Conversational AI
The assistant asks for missing details in chat rather than opening create/action forms. Explicit supported requests save through current CRM permissions; success is shown only after a successful server response. Name/code/ID ambiguity requires clarification. Phone, dates/times, customer type, prices and IDs are not invented. Voice still dictates into the input for review and manual send.

The common action catalog supports:

| Module | Chat write operations |
| --- | --- |
| Leads | Create, contact/detail edit, assignment, status, follow-up, internal note |
| Customers | Create and edit |
| Projects | Create, edit and stage update |
| Quotations | Create draft, edit and permitted status update |
| Invoices | Create draft and edit draft |
| Surveys | Schedule/reschedule with normal booking/location requirements |
| Loans | Create and edit with existing stage/relationship checks |
| Subsidies | Save application/tracker fields through the normal endpoint |
| Stock | Create/edit item and record permitted stock movement |

Reads/graphs still cover these nine modules within role scope. Supported writes are a finite field/operation allowlist, not arbitrary database access. Existing lifecycle, quotation approval, GST policy, customer linkage, manager-team and stock checks are reused. A Manager creating a project needs an allowed team lead; Sales contact edits are rejected rather than silently ignored. Uploaded evidence, payments/credits, issuing invoices, bulk/deleting through AI and external sending remain workspace operations. Financial creation always produces drafts; it does not issue documents or change GST policy.

Other-module writes go through the ordinary authenticated CRM routers over a fixed loopback address. The tenant Host and original actor Authorization are preserved; the model cannot choose a URL, method, tenant or privilege fields. Linked IDs are resolved within read scope first. Two simultaneous assistant requests per company/eight globally are allowed; normal CRM routes are not subject to this assistant gate. Awaiting Gemini does not hold a database connection.

Each write request has an actor/tenant-bound idempotency fence. Repeated request IDs reuse the result; in-progress/uncertain results are not blindly re-executed. If a downstream connection fails after an operation might have committed, the assistant tells the user to verify the workspace rather than claiming failure or repeating the write. Business validation errors ask for corrected details in chat.

## Validation
90 disposable MySQL integration checks passed, with no production business writes or external messages. They include Undo expiry/idempotency, actor/tenant restrictions, restore, recovery finalization, changed business-link protection, common-operation retry handling, real lead/customer/project/stock APIs, and draft-only invoice/quotation creation. 45 focused unit/lifecycle tests passed. Browser checks at 390/768/1440 cover delete/Undo, chat-only missing details/save, no action forms, and isolated lazy AI loading. Slow/failed-route recovery checks also passed. Two synthetic prompts were interpreted by the real configured Gemini model without executing them.

The earlier broad audit's 15 baseline failing checks remain documented in crm-loading-delete-audit.md. This release does not claim that every historical CRM workflow has zero defects or that every possible operation is supported by AI.

Live rollback backups: /var/backups/solar-crm/undo-ai-1796408436 plus the final actor-check source backup recorded during deployment.
