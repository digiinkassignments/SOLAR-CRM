# SolOps AI: final eight operation decisions

18 December 2026. All eight routes remain **unsupported by AI**, with exact source reasons below. No route was relabelled implemented, and no provider schemas were added. Existing source UI behavior is unchanged. These are local source limitations, not external blockers.

## `PATCH /api/leads/bulk-reassign`

Unsupported employee-wide transfer: source selects a changing, unbounded open-lead cohort inside a transaction without locking the selection or accepting the exact confirmed IDs. A lead assigned after preview can be moved without appearing in the approved payload. Source/destination existence and current active status are not validated by this controller.

Source: `controllers/leadController.js:bulkReassignController; models/leadModel.js:bulkReassignLeads`.

Safe alternative: Search the employee's visible leads, review explicit IDs, then use existing leads_bulk_assign in bounded batches with a fresh confirmation per batch. This does not claim atomic whole-employee transfer.

Required before support: Source service must validate both active users/team, bind exact expected IDs/count/version, lock and recheck the cohort atomically, and reject drift before moving any lead.

## `DELETE /api/lead-config/lead-sources/:id`

Unsupported irreversible option deletion: source counts only non-deleted leads and then hard-deletes the option without a transaction/lock or version guard. Deleted/history records are excluded from the decision, and an assignment can race the count.

Source: `controllers/leadConfigController.js:deleteLeadSource/deletePipelineStatus; custom_lead_sources lookup; leads.lead_source active-only count`.

Safe alternative: lead_source_save operation=deactivate preserves the option and existing historical values; existing source permissions and explicit confirmation remain required.

Required before support: Require a documented option-deletion policy, historical-reference checks, transactional reference checks and exact version-bound confirmation before exposing deletion.

## `DELETE /api/lead-config/pipeline-statuses/:id`

Unsupported irreversible option deletion: source counts only non-deleted leads and then hard-deletes the option without a transaction/lock or version guard. Deleted/history records are excluded from the decision, and an assignment can race the count.

Source: `controllers/leadConfigController.js:deleteLeadSource/deletePipelineStatus; custom_lead_statuses lookup; leads.status active-only count`.

Safe alternative: pipeline_option_save operation=deactivate preserves the option and existing historical values; existing source permissions and explicit confirmation remain required.

Required before support: Require a documented option-deletion policy, historical-reference checks, transactional reference checks and exact version-bound confirmation before exposing deletion.

## `POST /api/reports/exports`

Background export jobs remain unsupported: reportExportJobs uses a process-global Map; get/retry authorizes numeric user_id only, not tenant database/client scope. A same-number user in another tenant can resolve a known UUID. Jobs and retry results carry raw pack/file metadata, source packs include contact data, files are written under publicly served uploads/report-exports, and the startup worker uses defaultDb rather than a tenant-bound execution context.

Source: `services/reportExportJobs.js:create/get/list/retry/run/startWorker; routes/reportRoutes.js:export routes; app.js:/uploads static mount`.

Safe alternative: Use report_workspace view=pack for bounded authorized data, report_query for scoped queries, and the authenticated local report-pack/full-query JSON download actions. No background job or public file is created; local download bytes do not go to Gemini.

Required before support: Tenant-and-owner keyed persisted job lookup on every action; current role/feature/record scope at execution/download/retry; private tenant storage with authorized streaming; tenant-aware recovery worker; bounded pack allowlist; atomic claims, retry idempotency and retention. Then independently test each operation.

## `GET /api/reports/exports`

Job list SQL is tenant-DB and user filtered; no independent list-query cross-tenant leak is claimed. The background-job family is withheld because its linked detail/retry/download operations and public artifacts violate isolation. Background export jobs remain unsupported: reportExportJobs uses a process-global Map; get/retry authorizes numeric user_id only, not tenant database/client scope. A same-number user in another tenant can resolve a known UUID. Jobs and retry results carry raw pack/file metadata, source packs include contact data, files are written under publicly served uploads/report-exports, and the startup worker uses defaultDb rather than a tenant-bound execution context.

Source: `services/reportExportJobs.js:create/get/list/retry/run/startWorker; routes/reportRoutes.js:export routes; app.js:/uploads static mount`.

Safe alternative: Use report_workspace view=pack for bounded authorized data, report_query for scoped queries, and the authenticated local report-pack/full-query JSON download actions. No background job or public file is created; local download bytes do not go to Gemini.

Required before support: Tenant-and-owner keyed persisted job lookup on every action; current role/feature/record scope at execution/download/retry; private tenant storage with authorized streaming; tenant-aware recovery worker; bounded pack allowlist; atomic claims, retry idempotency and retention. Then independently test each operation.

## `GET /api/reports/exports/audit`

Export audit lists are tenant-DB and user filtered, but enabling this orphaned background-job view is withheld with the unsafe job family: it exposes IDs of artifacts whose get/retry/download service lacks tenant ownership. It is not classified as an independently demonstrated audit-query tenant leak. Background export jobs remain unsupported: reportExportJobs uses a process-global Map; get/retry authorizes numeric user_id only, not tenant database/client scope. A same-number user in another tenant can resolve a known UUID. Jobs and retry results carry raw pack/file metadata, source packs include contact data, files are written under publicly served uploads/report-exports, and the startup worker uses defaultDb rather than a tenant-bound execution context.

Source: `services/reportExportJobs.js:create/get/list/retry/run/startWorker; routes/reportRoutes.js:export routes; app.js:/uploads static mount`.

Safe alternative: Use report_workspace view=pack for bounded authorized data, report_query for scoped queries, and the authenticated local report-pack/full-query JSON download actions. No background job or public file is created; local download bytes do not go to Gemini.

Required before support: Tenant-and-owner keyed persisted job lookup on every action; current role/feature/record scope at execution/download/retry; private tenant storage with authorized streaming; tenant-aware recovery worker; bounded pack allowlist; atomic claims, retry idempotency and retention. Then independently test each operation.

## `GET /api/reports/exports/:id`

Background export jobs remain unsupported: reportExportJobs uses a process-global Map; get/retry authorizes numeric user_id only, not tenant database/client scope. A same-number user in another tenant can resolve a known UUID. Jobs and retry results carry raw pack/file metadata, source packs include contact data, files are written under publicly served uploads/report-exports, and the startup worker uses defaultDb rather than a tenant-bound execution context.

Source: `services/reportExportJobs.js:create/get/list/retry/run/startWorker; routes/reportRoutes.js:export routes; app.js:/uploads static mount`.

Safe alternative: Use report_workspace view=pack for bounded authorized data, report_query for scoped queries, and the authenticated local report-pack/full-query JSON download actions. No background job or public file is created; local download bytes do not go to Gemini.

Required before support: Tenant-and-owner keyed persisted job lookup on every action; current role/feature/record scope at execution/download/retry; private tenant storage with authorized streaming; tenant-aware recovery worker; bounded pack allowlist; atomic claims, retry idempotency and retention. Then independently test each operation.

## `POST /api/reports/exports/:id/retry`

Background export jobs remain unsupported: reportExportJobs uses a process-global Map; get/retry authorizes numeric user_id only, not tenant database/client scope. A same-number user in another tenant can resolve a known UUID. Jobs and retry results carry raw pack/file metadata, source packs include contact data, files are written under publicly served uploads/report-exports, and the startup worker uses defaultDb rather than a tenant-bound execution context.

Source: `services/reportExportJobs.js:create/get/list/retry/run/startWorker; routes/reportRoutes.js:export routes; app.js:/uploads static mount`.

Safe alternative: Use report_workspace view=pack for bounded authorized data, report_query for scoped queries, and the authenticated local report-pack/full-query JSON download actions. No background job or public file is created; local download bytes do not go to Gemini.

Required before support: Tenant-and-owner keyed persisted job lookup on every action; current role/feature/record scope at execution/download/retry; private tenant storage with authorized streaming; tenant-aware recovery worker; bounded pack allowlist; atomic claims, retry idempotency and retention. Then independently test each operation.

## Evidence boundary

The accompanying source-safety contracts verify all eight fixed routes remain absent from registered dispatch and their alternatives retain source routes, bounded inputs and confirmation gates. Sixteen checks passed. Three controlled-source diagnostics execute the original functions against VM-isolated synthetic adapters: cross-tenant same-number ownership lookup, changing employee cohort, and active-only master deletion. No real database, files, worker or network runs in those diagnostics. Passing diagnostics reproduce known quarantined defects; they do not certify source fixes. Existing positive operation and security suites supply separate execution evidence for alternatives.
