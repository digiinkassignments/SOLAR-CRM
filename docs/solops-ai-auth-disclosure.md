# SolOps AI: authentication and external disclosure review

17 December 2026. Local synthetic fixtures only. No provider requests, real customer records, production schema changes, pushes or deployment were used for this review.

## Authentication verification

`node solar_crm_backend/tests/integration/solopsAiAuth.mysql.cjs` uses the real `sessionGuard`, `authMiddleware.verifyToken`, `loginSessions.validate` and persisted `login_sessions` rows. JWTs are signed by the application JWT library and sessions are created through the actual session service. The suite seeds users in a unique `qa_solops_ai_auth_*` database on localhost port 3317 and drops only that owned schema afterward.

It verifies all six role sessions, missing/invalid JWTs, valid JWTs without session rows, revoked rows, session expiry, JWT expiry, disabled employees, role changes, cross-tenant claims, company suspension, AI subscription restrictions, private conversation ownership, owner-only confirmation, role changes between preview and execution, preview expiry, concurrent confirmations, single actual lead persistence and replay protection. Further assertions check record-level denial, changing read-only controls after preview, and the actual role-filtered tool catalogue.

This is not a password-login endpoint test. Tenant resolution and master company/plan lookup use a local fixture adapter; the session gate is not mocked. The existing database security and persistence suites separately exercise uncertain writes, workflow advisory locks, snapshot/configuration changes, cancellation and prompt/argument validation. Do not combine those mock-business tests with this actual-handler count or label every role/record permutation certified.

## Production disclosure is disabled until review

Real outbound provider requests now fail closed unless deployment configuration contains both:

- `SOLOPS_AI_DATA_POLICY_APPROVED=reviewed-v1`
- `SOLOPS_AI_DATA_POLICY_REVIEW_REFERENCE=<actual approved review identifier>` (6–160 characters)

Neither has been set by this work. A tenant administrator cannot turn this policy approval on through CRM settings, a message, tool arguments or the model. Existing tenant enable/read-only/role/category controls remain additional restrictions. `/settings` returns `data_disclosure` status so the client can show the unresolved deployment policy. The message endpoint checks before invoking the agent; the provider transport also checks before retrieving credentials or making real network requests. History, source CRM operations and normal CRM remain available without Gemini. Provider verification also requires the gate or the approved isolated QA scope.

A server-side `provider.withSyntheticQa(db, actor, fn)` helper supports the previously approved synthetic-only live QA. It requires mysql2 connection configuration pointing specifically at `127.0.0.1:3317`, an owned `qa_solops_*` schema, an actual `SELECT DATABASE()` match, and an active persisted synthetic actor whose ID/name/email match the fixture (`QA ...`, `qa...@example.invalid`). It is not an HTTP parameter or environment bypass. Async-local scope expires after its callback and does not enable other requests. Test-only injected transports remain available for offline parser tests; production routes never accept a transport from the client.

## Outbound field policy

Existing permission-filtered tool declarations omit internal endpoints. Existing redaction removes credential keys, configured secrets, JWTs, API tokens, PAN, IFSC and labelled financial identifiers. Existing bounded serialization limits result depth, array size and text volume.

The provider now additionally projects stored CRM facts before serialization. For tool results and stored context envelopes it withholds contact email/phone/mobile fields, addresses, coordinates, notes/remarks/descriptions, attachments/documents/file paths/file URLs, signatures, bank/contact details, raw webhook payloads and HTML bodies. IDs, display names, business status, amounts and dates remain available for authorized task selection and calculations. This projection does not change the CRM record or the data shown by the existing authenticated interface.

The current user request, recent own user messages and user-supplied pending/action arguments may still contain personal information intentionally supplied by that user; they remain credential-redacted, not anonymized. Approved company knowledge is text and can contain business information. Display names and business facts are still customer data. Regex redaction cannot guarantee removal of all sensitive free text. Consequently minimization does **not** replace the mandatory policy approval, tenant/role checks, lawful basis, contractual review or user guidance.

## Exact outstanding external review

No Gemini account console or billing/data-retention configuration was inspected. An authorized owner must review the exact configured Gemini project/account and model, applicable paid/unpaid service terms, permitted business data classes, retention/logging settings, processing region, subprocessors, customer agreements/notices and deletion procedures. Record the approved policy version and actual review reference only after those checks. Synthetic QA and function-schema approvals do not authorize real production data. Production readiness remains blocked on that review; do not populate approval variables as a test workaround.

## Files and evidence

- `services/solopsAi/provider.js`: fail-closed outbound gate, isolated QA scope and field projection.
- `routes/solopsAiRoutes.js`: policy status and message-entry preflight.
- `tests/solopsAiDisclosure.test.js`: 3 offline policy/projection checks passed.
- Existing `tests/solopsAi.test.js`: 13 provider/core checks passed unchanged after this work.
- `tests/integration/solopsAiAuth.mysql.cjs`: **45 assertions passed** through real session middleware and actual local lead creation. Local fixture only; no provider calls.
