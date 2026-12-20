# SolOps AI local acceptance and eventual rollout

On 18 December 2026, the owner explicitly authorized publishing the current completed work to GitHub and the VPS. This is a guarded web/backend code release, not final AI production acceptance. Unresolved acceptance gates remain documented. Do not enable real-data provider transmission or perform production AI-table initialization as part of this code-only release. Flutter/native files are excluded; the supported mobile experience is the existing responsive PWA.

On 20 December 2026, the owner explicitly authorized GitHub and VPS release of the completed continuation. The guarded code release is deployed; see `solops-ai-deployment-2026-12-20.md`. Production AI-table initialization and real-data provider enablement remain separate unapproved gates.

## Additive migration

The tenant-local store creates seven `solops_ai_*` tables (settings, conversations, messages, runs, actions, usage, executions); the saved workflow service creates `solops_ai_workflows`; private evidence metadata adds `solops_ai_attachments`. Existing legacy AI and business tables are retained. Company knowledge reuses `solar_ai_knowledge`. No business record conversion or destructive migration is performed.

Before an approved rollout: take verified tenant schema/data backups, validate the exact nine-table DDL on staging with the production database version, check the application DB account's additive DDL privileges, and confirm indexes. Apply/initialize the AI store for explicitly selected tenant databases only. Do not enumerate or migrate arbitrary databases from model input. Conversation privacy starts from the existing authenticated user ID inside each tenant DB.

Default controls disable AI, set read-only, and disable actions. Administrator enablement must be deliberate. First enable read-only for a selected staging tenant, verify all roles and plan/session revocation, then enable only accepted action categories. Existing entitlements are respected; no new plan prices are created. Review retention policy for conversations, prompts and audit before enabling production use.

## Operational controls

`SOLOPS_AI_DISABLED=1` provides an immediate backend kill switch. It blocks AI requests without stopping ordinary CRM. Per-company and per-user quotas are stored transactionally in IST daily rows. Provider calls and source API transport are bounded. Never automatically replay an uncertain action; review the original business record and retained action audit.

Observe AI request errors, provider quota, daily usage, source validation failures, pending/uncertain actions and normal CRM response latency. Do not log credentials or full prompts/customer datasets. Persisted execution audit contains redacted arguments, actor, tenant/correlation, state and relevant before/result facts.

## Rollback

Disable AI using the kill switch and company controls first. Stop accepting new confirmations, review in-flight/uncertain writes, and preserve audit. Roll back the application artifact to the approved prior release if needed; retain additive tables for investigation and safe history recovery. Do not drop AI or business tables as a rollback step. Previously completed business writes are not undone by cancelling a workflow or disabling AI.

Flutter/native is outside this release scope by owner instruction. Preserve those files as they are; do not run native builds or use native acceptance as a pending release gate. Mobile verification applies to the responsive web/PWA.

## Controlled initialization command

`solar_crm_backend/scripts/initializeSolopsAi.cjs` accepts exactly one explicitly named database with `--database`. It never loads the application `.env`. Supply dedicated staging connection credentials through `SOLOPS_AI_INIT_HOST`, `SOLOPS_AI_INIT_PORT`, `SOLOPS_AI_INIT_USER`, `SOLOPS_AI_INIT_PASSWORD`; set `SOLOPS_AI_INITIALIZATION_TARGET=staging` only after confirming the target and backup. Run the command on staging only. This work does not authorize production migration.

The shared `schema.js` owns the seven core definitions and workflow definition; `attachmentSchema.js` owns the ninth private-evidence definition. The explicit initializer reviews and initializes all nine. Normal production requests only probe existing tables and fail closed with `AI_SCHEMA_REQUIRED` when unavailable. Automatic development creation is restricted to explicit development mode or isolated localhost:3317 `qa_solops_*` schemas; production ignores those automatic modes. Explicit initializer capability is reserved for the reviewed operator command. Initialization does not alter/drop business or legacy AI tables. Test evidence: eight actual local checks, including concurrent initialization and retention of an existing conversation.

Keep a minimum pool capacity sufficient for one advisory-lock connection plus source/transaction work; validate actual deployed pool limits and DDL/advisory privileges on staging. Missing table probes fail AI without changing normal CRM routing. Restore target backups only through the reviewed database recovery process; do not drop AI tables as rollback.
