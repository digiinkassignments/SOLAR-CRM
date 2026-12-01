# Lead Management Phase 2

Implemented on web/backend:
- Server-computed alerts, deterministic urgent-first priority, at most three visible chips; complete alert codes retained for filters.
- Tenant settings: new-lead contact 2 days, other-lead contact 7 days, quotation idle 7 days, upcoming survey 24 hours by default. Super Admin can update Settings > General & Company > Lead alert thresholds.
- Box, Table and Grid share status, next step, alerts, and IST date formatting. Table includes activity and follow-up; Grid is compact.
- Alert and next-step filtering and earliest-next-action sorting run before pagination across permission-scoped model batches. Effective status filtering also uses the shared summary.
- Missing due dates sort last. Closed/on-hold leads do not get active follow-up/contact warnings. Duplicate warnings remain available.
- A logged contact is a Connected call or Meeting completed, or a legacy Call/Phone Call/Meeting/WhatsApp entry without an outcome. Failed calls and notes do not reset the clock.
- Date-only follow-ups turn overdue on the next IST calendar day; timed follow-ups turn overdue after their exact time.

Implementation notes:
- crm_lead_alert_settings is created lazily per tenant; no customer records are migrated.
- Advanced filters scan scoped batches of 200 without truncation, then paginate. Large tenants may benefit from materialized summaries later; no performance benchmark was run.
- User requested no testing. No test suites or functional verification scripts were run. Production build is part of deployment, not acceptance verification.
- Only Phase 2 web/backend changes are in this release; mobile work is outside this request.
