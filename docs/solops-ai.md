> Current status: registry expanded to 127; see [current release report](solops-ai-release-report.md) and [coverage](solops-ai-coverage.md). Earlier counts below describe prior verification snapshots, not current acceptance.

# SolOps AI implementation and verification

Branch: `feature/solops-ai-agent`. Status: development; not deployed or approved for production. This document distinguishes verified behavior from remaining release work.

## Implemented

Global lazy-loaded web panel in company role layouts, responsive widths/fullscreen, private persistent chats, title search/rename/delete, historical owner-only archive, text and optional browser voice input, copy, structured results, bounded tables/JSON downloads, verified-value charts and explicit action previews. Admin controls include enable/read-only/actions, roles, categories, daily limits and approved company knowledge.

The backend exposes only named registered tools. Source APIs are called through authenticated fixed loopback dispatch, retaining role/team/session and business validation. Tenant and active subscription/plan are checked on entry. No arbitrary SQL, URL or code execution tool exists. Optional plan `has_ai` is respected when present. No pricing changes are made.

Writes bind the actual preview payload, owner, conversation, current role/configuration, expiry and relevant source snapshot. Confirmation rechecks access and atomically claims a single-use action. Interrupted/uncertain writes are retained for review and never automatically replayed. Money/work attestations do not replace source validation. Execution audit remains when chat messages are deleted.

The configured `GEMINI_API_KEY` and `GEMINI_MODEL` stay server-side. There is no fallback model. Gemini JSON Schema declarations use `parametersJsonSchema`; the OpenAPI-style `parameters` field rejected the complete strict schemas. No raw provider error is exposed. User-approved compatibility verification sent only tool names, descriptions and input schemas, with no customer records, credentials or endpoint URLs.

Eight additive tenant-local tables are created lazily by the new service, disabled/read-only by default. Existing AI history/knowledge tables are preserved. Legacy AI routes are disabled so they cannot bypass current controls.

See [operation inventory](solops-ai-inventory.md) for 111 registered operations, role allowlists, endpoints and core required fields. Registered coverage alone does not certify each business workflow.

## Verification on 17 December 2026

- Configured `gemini-3.5-flash-lite`: live function calling and structured output checks passed; full 111-tool schema compatibility passed after the declaration format fix. Synthetic prompts only.
- 133 focused unit/security/contract checks: strict schemas, authorization, redaction, context, real form requirements, verified chart data, exact configured model and safe errors.
- 54 disposable MySQL checks: private chats, cross-company isolation, quotas, drafts, confirmations, stale/forged/expired previews, idempotency and uncertain writes. Provider and business dispatch mocked.
- 37 actual local HTTP checks: authentication/tenant/plan gating, lead creation, Manager Meta scope/reassignment, deterministic calculator, invoice draft/issue/payment and FIFO movements/insufficient-stock rollback. Real application business handlers; synthetic local fixtures. The session validation gate is stubbed in this harness.
- 36 browser checks at 360/768/1440 pixels: no provider calls before opening, draft persistence, action binding, history and controls, no page overflow/errors. API/provider mocked.
- Frontend production build passed, with the repository's existing large-chunk warning.

Tests never use production databases. The MySQL harnesses create and drop uniquely named local QA schemas. Credentials and generated screenshots/build output must not be committed.

## Outstanding release work

Do not represent this branch as complete or deploy it until the following are resolved:

- Native Flutter migration, analysis and a current Android release APK are verified; see [native verification](solops-ai-mobile.md). Physical-device/emulator and iOS acceptance remain open.
- All 111 registered tools have actual local HTTP execution evidence: 103 successful business operations and 8 domain rejections. Positive execution for those eight prerequisites and all role/state permutations remain open.
- Saved dependent workflow plans now preserve actual ID bindings, progress and cancellation. Each write still requires confirmation; broad live model workflow acceptance remains in progress.
- Gemini SSE now parses streamed text/function parts with cancellation and bounds; the browser receives buffered, redacted text deltas and final results. Native uses the JSON endpoint.
- Web funnel charts now use the funnel renderer; native chart rendering remains platform-specific.
- Required object/array fields now use validated JSON editors. Read-tool missing fields are requested conversationally, never presented as executable write confirmations.
- Owner-only conversation text/title search and history/message pagination are implemented.
- Evidence uploads, destructive/security administration, generic record/contact edits and bulk imports remain manual CRM operations unless explicitly registered and validated.
- Complete adversarial/ambiguity tests, all-role UI/access checks, browser voice fallback and business acceptance scenarios; review a concrete diff and rollout/rollback procedure.

No GitHub push or VPS deployment was performed for this feature. The implementation prompt requires separate explicit production approval after local acceptance.

See [111-tool coverage](solops-ai-coverage.md) and [release report](solops-ai-release-report.md) for current execution evidence and acceptance gaps.
