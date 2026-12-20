# Additional business capability verification

18 December 2026. Web/PWA scope only. These adapters use existing fixed HTTP routes; no source permission or business rule was changed.

| Declaration | Source operation | Important boundary |
|---|---|---|
| sales_workflow_settings | GET sales-workflow/settings | Existing sales roles |
| sales_workflow_view | GET sales-workflow/actions; GET sales-workflow/leads/:id | Existing own/team/Meta assignment filtering |
| sales_discussion_record | POST sales-workflow/leads/:id/action | Explicit confirmation, current lead snapshot, reported outcome, no implicit status change |
| sales_workflow_settings_save | PUT sales-workflow/settings | Administrator, confirmation and current settings snapshot |
| field_work_choices | GET field-work/engineers; GET field-work/catalog | Existing field roles; choices do not prove allocation |
| project_planning_overview | GET projects/stats; GET projects/completed-surveys | Administrator only: the legacy source queries do not filter individual assignments |
| lead_related_activity | GET leads/:id/logs/:entryId/related | Source lead/related-record access; no document/file query parameters |
| manager_team_followups | GET leads/team/followups | Manager only, source own/team/Meta scope |
| calendar_employee_choices | GET calendar/employees | Administrator only |
| lead_occasion_events | GET leads/events/birthdays | Existing sales scope, bounded paging, no greeting delivery |
| calculator_record_save | POST calculator/save | Deterministic actual engine; explicit inputs only; unlinked records only |
| calculator_state_save | PUT calculator/state-values/:state | Actual revision and named sources; complete positive numeric subset |
| duplicate_record_view | GET duplicates/check; GET duplicates/report | Original masking, can_open and administrator report rule |
| my_business_profile | GET profile | Positive projection removes legacy password hash and security fields |
| company_role_directory | GET roles; GET roles/permissions | Read definitions only, no permission changes |
| lead_delete_undo | POST leads/delete-undo/:actionId | Own actor/tenant UUID, original ten-second atomic deadline |

Evidence: `node --test solar_crm_backend/tests/solopsAiBusinessCompletion.test.js` passed **16 tests**, including all sixteen declarations across six role identities, read-only write denial, closed schemas and actual source outcome/date validation. These are local unit/contract checks, not actual HTTP operation execution.

`node solar_crm_backend/tests/integration/solopsAiBusinessCompletion.mysql.cjs` passed **21 checks** against a newly created and subsequently dropped `qa_solops_business_*` database on localhost port 3317. The real sales workflow router and SQL persisted settings and a discussion follow-up, retained the original lead status, updated the next action, and rejected manager settings writes, engineer access, invalid settings, missing leads and a hidden status change. Real state-value service updates and stale-revision rejection, deterministic unlinked calculator persistence, and owner/tenant-bound transactional lead-delete undo were exercised too. Synthetic identity injection substitutes authentication in this isolated source test; it does not certify real-session middleware. No provider call or real recipient was used. The broader AI executor confirmation flow still requires coordinated integration verification after registry integration.

The user separately approved all sixteen declaration names, descriptions, schemas and synthetic tests. Live results and isolated source evidence are described below. The undo adapter relies on the original atomic ownership/tenant/deadline transaction rather than hashing the pending-list response, because that response contains a changing `server_ms` on each read; it still requires exact UUID payload confirmation and cannot extend expiry.

The field-work consumer-number lookup is deliberately not wrapped yet: its source handler can return a different lead/survey without applying per-record assignment scope. That needs an authorization decision/source correction before provider exposure; it is not classified as completed or externally blocked. Legacy project summary reads are explicitly administrator-only for the same reason rather than widening visibility for engineers/managers. Private evidence download routes remain attachment/download-bridge work, not represented as completed by the metadata-only related-activity reader. Calendar notification retry is not included because it can resend external communications and needs definite-failure/uncertain-delivery verification before exposing it safely.

## Coordinated follow-up evidence

`RUN_SOLOPS_AI_BUSINESS_SOURCE=1 node solar_crm_backend/tests/integration/solopsAiBusinessCompletion.mysql.cjs` passed **33 assertions** on a fresh isolated local database. This includes the original 21 assertions, eleven additional actual fixed-route reads covering the remaining registered business capabilities, and a successful actual lead snapshot used by the discussion preview. All sixteen business capabilities have positive source-operation evidence: the discussion/settings writes and readers execute actual HTTP routers; calculator persistence invokes the actual controller; state revision and undo invoke the actual business services. This is not 33 separate capabilities or 33 confirmed AI writes. Synthetic authentication substitutes for session authentication and real-session acceptance remains a separate suite.

The fixture now initializes the same actual survey and field prerequisites used by the broader API suite, supplies its own synthetic signing secret and session identity, and blocks all master-database access through a throwing fixture adapter. It creates and drops only a unique `qa_solops_business_*` schema on localhost port 3317. No production migration, Flutter work, external recipient delivery or provider-policy enablement is performed.

Opt-in live tests use `RUN_SOLOPS_AI_BUSINESS_LIVE=1`; `SOLOPS_AI_BUSINESS_LIVE_ONLY` selects a comma-separated retry subset. Each schema hash is checked against the explicit approval manifest. Read results use the actual local source router. Every write stops at a real confirmation preview and is cancelled without confirmation. Historical quota and fixture failures remain in the logs; they are not counted as successful business execution.

Final individual live result: **16/16 passed across bounded runs: 11 actual read results and 5 unconfirmed write previews**. Initial run passed 12, with three HTTP 429 quota failures and one missing synthetic calendar-session flag. The targeted retry passed three readers; after initializing the actual local survey prerequisites, the final discussion-only retry passed. The final run retained all 33 local assertions plus one live aggregate assertion (34); these overlapping assertions must not be summed across runs. Machine-readable consolidated evidence: `.tmp/solops-ai/business-verified-live.json`; individual logs retain the earlier failures. No live Gemini write was automatically confirmed.
