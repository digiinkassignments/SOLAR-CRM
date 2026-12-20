# Handover release — 20 December 2026

Owner explicitly authorized live release, including the previously identified legacy-project normalization.

- GitHub branch: `feature/solops-ai-agent`; initial implementation commit `1e5e1c9`. The final legacy-date correction and this record are included in the subsequent release commit.
- Deployed 13 runtime source files after base/current hash checks, staged JavaScript syntax checks and a fresh production frontend build. No dependency or environment changes.
- Private application/affected-record backup: `/var/backups/solar-crm/handover-completed-1797782155`. Before migration, the backend was stopped to prevent concurrent writes. JSON backups were read back, parsed and hashed on the VPS; customer records were not copied to GitHub or any AI provider.
- Four configured active/default databases checked; one active `Handover Done` project in one tenant normalized to `Handover` with a minimal Completed handover record. No training, payment, dates or signatures were invented. Stage history and existing evidence compared unchanged; a second run changed zero projects. Other projects were not normalized.
- Final controller correction permits recording the actual date when a legacy completed record has no historical handover date. Previously recorded completed dates remain locked. Isolated MySQL checks expanded to **40 passed**; focused completion/migration unit checks **8 passed**. Earlier full backend run **695/695 passed**, existing project-flow **38 checks** and subsidy **18 scenario groups** passed; responsive form **36 checks** and stage helper **15 checks** passed.
- Frontend index SHA-256: `50e510cbb6a8f82510e6cb2a847a270cff142b69cd12ae9ccd754e8b6b8de337`. Existing hashed assets retained and entry points switched after backend readiness.
- Independent live checks passed for Amprisia and Digiink: HTTP 200 for HTML, all 34 entry assets per tenant, manifest and service worker; unauthenticated AI API returns 401. Backend PM2 process online. These are deployment smoke checks, not authenticated production customer-write tests.

Eleven canonical stages and unchanged automatic/manual subsidy behavior are deployed. Flutter, unrelated working files, production AI-table initialization and provider-disclosure flags were untouched. No real-data AI enablement or external message test was performed.

Application rollback uses the private source/frontend backup and PM2 restart. Preserve the separately verified normalization and audit/history; any requested data reversal requires reviewing the affected-row backup, not dropping tables or deleting history.
