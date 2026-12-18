# SolOps AI focused security review

Reviewed 17 December 2026. Local synthetic data only; this review made no provider requests and changed no production data.

## Fixed findings

1. **Concurrent workflow advancement could leave an orphan confirmation.** Revision checks happened after `executor.prepare` inserted a pending action. Two simultaneous callers could prepare the same step, with a losing revision update leaving a usable action. `workflows.js` now acquires a dedicated MySQL advisory lock before create, advance, cancel or action replacement. Its bounded server-global lock name includes a hash of the actual database name and conversation ID. Contention returns HTTP 409 before preparing another action. The connection and advisory lock are released in `finally`.
2. **Cancellation could race with action execution.** The cancellation transaction previously counted executing actions without locking them. It now locks the referenced action rows before checking state and cancelling pending actions. A concurrent atomic confirmation claim either wins first and cancellation is rejected, or sees the cancelled state and cannot execute.
3. **Conversation deletion could proceed during an executing action and retain the workflow plan.** Deletion now locks the conversation's action rows and rejects deletion while an action is executing. It deletes the owner conversation's workflow plan along with history, including deployments where the optional workflow table already exists. Existing execution audit retention remains unchanged. Uncertain writes remain non-replayable.

## Actual verification

`node solar_crm_backend/tests/integration/solopsAiSecurity.mysql.cjs`: **13 checks passed**, using a disposable local MariaDB schema, real action/workflow persistence and transactions, synthetic CRM results and no Gemini. This includes concurrent workflow creation, concurrent advancement, cancellation contention, exactly one pending action, cancellation of that action, rejection of cancellation/deletion during execution, private ownership, deletion of saved plans, and credential redaction.

`node solar_crm_backend/tests/integration/solopsAi.mysql.cjs`: **54 checks passed** after these changes. This suite uses actual local database persistence with mocked provider/business dispatch. It exercises owner and database isolation, confirmation binding, stale snapshots, concurrent confirmations, expired actions, role gates, uncertain outcomes, required custom fields, superseded previews, configuration changes, saved conversational context, private history and workflow dependencies. It is not a substitute for real CRM service or live Gemini execution tests.

## Enforcement inspected

- Tool methods and paths are selected from the internal registry; the model cannot supply an arbitrary endpoint or SQL query.
- Loopback transport forwards the existing actor bearer token and tenant Host into normal CRM routes. It does not impersonate an administrator.
- Tool role/category/plan settings are rechecked at preparation and confirmation. Owner, payload hash, expiry, current configuration, role and record snapshot are checked before the single-use action claim.
- Failed or interrupted business writes with ambiguous outcomes become uncertain and are not automatically retried. Confirmations cannot be supplied by a model function.
- Workflow bindings accept prior verified scalar results, reject prototype paths, and cannot replace permission checks on the next operation.

## Scope and limitations

This focused review does not certify all 111 business operations or all underlying legacy CRM record policies. Those require the separate tool coverage and actual API test report. Prompt wording is not a security boundary: backend permission checks and explicit confirmations remain mandatory. Advisory locking requires the application database user to execute `GET_LOCK` and `RELEASE_LOCK`; unavailable locking fails closed. Holding a lock uses one extra pool connection until that bounded workflow advancement completes. Conflicting UI requests should refresh after HTTP 409. No automatic deployment approval is implied.
