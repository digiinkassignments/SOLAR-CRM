# Lead Management Phase 5 — web/backend

Implemented:
- Durable tenant-scoped lead event outbox. Activity and in-app notification rows are committed together; queued delivery retries after failure. Existing tenant reminder scheduler drains the queue each minute; lead list/timeline reads also drain relevant pending events.
- Quotation creation, revision, duplication, explicit status change, public acceptance and successful mail-server acceptance events. Quotation state change plus queued activity is transactional.
- Project creation from normal and feasible-survey conversion paths, plus source-backed reconciliation for other creation paths and project stage logs.
- Complete survey details from both legacy completion API and field-work submissions. Field reschedule events include old/new slots and reason; cancellation adds engineer/date/time metadata. Schedule/cancel/status/reassignment notifications use durable outbox delivery.
- Survey documents, customer document vault and field photo/PDF uploads log category and protected related-record references. No private storage path is copied into activity text.
- CRM WhatsApp deep links record WhatsApp Opened, never falsely Sent. Explicitly lead-linked provider sends record API acceptance; signed delivery webhooks record sent/delivered/read/failed states using persisted provider-message correlation. Generic integration test messages are not guessed onto a lead.
- Follow-up schedule/completion events, missed follow-up/survey detection after 15 minutes, owner/manager notifications and assigned-engineer survey notices. A stale missed notification is suppressed when its task was rescheduled/completed before delivery.
- Old stored facts backfill with real recorded dates; unknown historical actors/transitions/delivery are not invented. Historical backlog does not trigger a notification blast.
- Customer 360 Lead Activity tab uses the exact protected lead timeline endpoint, linked-lead selector, filters, load-more, add remark, Internal only, 10-minute author edits and related-record modal. Old/new values and structured operational details are shown in both lead and customer timelines.
- Engineer notifications omit commercial text. Full commercial activity remains restricted to sales hierarchy roles; engineers continue using their assigned survey workspace.
- Phase 4 permanent-delete cleanup includes the event outbox. Independent lifecycle audit remains preserved.

Operational limits:
- Existing scheduler is in the backend process, and persisted queued events survive restarts. Reconciliation processes bounded batches; very large historical backlogs may take several scheduler cycles.
- Push notifications depend on existing Firebase credentials/tokens. In-app notification storage is durable; push delivery uses the existing best-effort push service.
- Opening external WhatsApp or a mail server accepting a message does not prove customer delivery. Only provider-confirmed delivery events say delivered/read.
- No Flutter source changes. No tests or functional verification scripts were run per user instruction; only syntax validation and the production deployment build.
