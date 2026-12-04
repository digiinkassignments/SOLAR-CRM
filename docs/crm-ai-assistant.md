# CRM AI assistant

Admin, Manager and Sales users can open the floating **CRM AI** button. Ask in Hindi, Hinglish or English. Optional microphone dictation uses browser speech recognition (`hi-IN`); grant microphone access, review the transcript and then send. Voice support depends on browser/device and its speech service.

Supported: accessible lead search, active sales team lookup, scheduled follow-ups, Admin/Manager invoice/collection/accepted quotation reports, one-lead assignment and follow-up scheduling. Sales reports explain their accounting basis; accepted quotation creation dates are not payment dates. Results are computed from saved CRM data. This version does not read Google Sheets, perform bulk actions or answer general questions.

Changes to existing leads require exact record selection, a server preview and explicit confirmation. Previews expire after ten minutes and recheck current lead state/permissions. Duplicate confirmations reuse the recorded result. Follow-ups use IST and the existing CRM history/calendar/notification flow.

Admin: **CRM AI → gear → AI settings**. Gemini API keys are encrypted per tenant. A blank replacement field keeps the current key; no secret is returned to the browser. Existing server Gemini settings provide the fallback if no tenant key exists. Disabling the assistant blocks its operations but leaves settings available to Admin.

Request text and recent conversation context go to Gemini for intent parsing. A second AI pass receives the permission-filtered CRM facts described below; raw SQL and credentials are never sent. Normal CRM access controls still apply. Unrelated questions are refused. A provider failure displays an error without changing records. High-demand errors receive two brief retries; quota/key/model problems need Admin attention.

Validation: 37 unit/lifecycle checks, 63 disposable MySQL integration checks (no production business writes or outbound notifications), and report/preview/confirm/settings UI checks at 390, 768 and 1440 pixels. Microphone permission and accuracy require a real device check. Verify one real workflow with the client before broad rollout.


## Global CRM assistant upgrade
Every chat request now uses Gemini interpretation, including suggestion buttons. A second structured AI pass analyzes only the permission-filtered facts retrieved for that request. Generated analysis is clearly labelled and separated from verified records and charts. If analysis fails, its error is shown while the verified result remains available.

Read tools cover leads, customers, projects, quotations, invoices, surveys, loans, subsidies and stock, within Admin/Manager/Sales access. Inventory and project access is further limited by role. Records are bounded to 20, aggregates to 40 groups and activity to 12 entries. Counts and totals use full matching results; listed samples and truncated groups are labelled. Financial analysis distinguishes invoice face value, recorded invoice receipts and accepted quotations. Owner attribution uses current record ownership, not historical salesperson attribution. Date ranges are limited to one year.

Writes: single-lead assignment, follow-up scheduling, pipeline status changes and internal notes. Existing status lifecycle checks are shared with the ordinary status endpoint. Scheduled surveys, required linked projects/customers and contradictory notes retain their existing restrictions. Missing follow-up time opens an editable draft rather than inventing a time. On Hold needs a future revisit date/time. Preview and confirmation remain actor/tenant bound and idempotent. Successful changes refresh the Leads list.

Graphs are responsive bar/line/pie charts with a table view, using server-calculated values. No model code is executed. Conversation context includes recent authorized result references to handle follow-up requests such as ?show that as a graph.? Microphone dictation only fills the text box; it does not submit or save anything.

Unsupported actions (bulk writes, deletes, invoice/payment creation, stock edits etc.) are not executed; the assistant asks for clarification or points to the relevant workspace. CRM-only does not mean unrestricted database access. Gemini availability, quota and model latency remain external dependencies. No API keys or integration credentials are exposed to the model.

On transient primary-model overload or timeout, the assistant makes one attempt with the verified same-provider `gemini-3.1-flash-lite` backup. The saved primary model is unchanged. Responses identify backup usage. Key/quota/configuration failures are not hidden by this fallback.


## Direct lead creation and loading isolation
New-lead requests collect missing name, valid Indian mobile, next action and future IST date/time. Managers choose an allowed salesperson; Sales are assigned to themselves. The **Add lead** button saves directly without a separate preview/confirm screen, retaining duplicate checks, current permissions and atomic request-ID idempotency. Success says ?Lead added. You can edit the remaining details.? Existing-lead mutations still use preview/confirmation. No missing contact details or follow-up time are invented.

The launcher loads the assistant and charts only after it is opened. Until then, normal CRM navigation downloads no assistant bundle and makes no assistant requests. Once opened, chat remains mounted across routes. A failure loading the optional assistant stays inside its own error boundary.


## Current conversational flow
The current chat uses the common operation catalog and collects missing details in messages. Separate action forms/previews are no longer returned by chat. Legacy preview endpoints remain for compatibility; current capabilities, permissions, limits and single-lead Undo behavior are documented in [undo-and-conversational-ai.md](undo-and-conversational-ai.md).
