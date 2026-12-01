# Lead Management Phase 3 (web)

Implemented:
- Current-status action menu, keyboard-operable menu list, mobile web bottom sheet, 44 px actions.
- Booked survey: reschedule/cancel; completed survey: quote; quoted/negotiation: follow-up, revise, mark-won eligibility; Won: linked customer/project; Hold/Lost/Invalid: reopen.
- Disabled actions explain eligibility; quotations require a qualified active lead, and a booked survey must first be completed or cancelled.
- Cancellation requires a reason, retains survey history, returns an active lead to Qualified, and notifies engineer/owner/manager.
- Rescheduling prefills the actual booking, requires reason, logs old/new schedule and notifies affected engineers/owner/manager.
- Lost requires reason; On Hold requires future revisit date/time in IST. Reopen requires reason and clears closed_at.
- Status contradictions use a keyword check on latest discussion, with acknowledgement tied to the current activity ID and mandatory explanation. This is a heuristic, not semantic understanding of arbitrary language.
- Assignment/reassignment requires reason, active salesperson, team scope, and notifies previous/new owners. Generic edit cannot bypass the dedicated owner-change action.
- Status, cancellation and assignment are committed together with their timeline event in a transaction; server permissions are enforced.
- Revision action opens the linked quotation editor through the existing protected quotation API.

Boundary:
- Mark as won is available after customer/project links exist; this phase does not fabricate customer/project records or replace the confirmed-customer conversion flow.
- Archive retains the existing soft-archive confirmation. Recycle-bin/restore administration is outside this phase.
- Mobile bottom sheet refers to responsive web; Flutter source was not changed.
- No tests or functional verification scripts run, per user instruction. Production deployment build passed; PM2 backend restarted online.
- VPS backup: /var/www/solar_crm/backups/timeline-edit-20261127-081222
