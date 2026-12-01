# Lead management Phase 4 ? web

- Managers see their team's archived leads; Super Admin sees all. Search and pagination included.
- Archive and restore are atomic with timeline events and an independent lifecycle audit. Existing soft-archived leads appear in the list; legacy archive dates remain explicitly unavailable.
- Scheduled visits must be cancelled before archiving, to avoid leaving an unavailable lead in an engineer's bookings.
- Permanent deletion is Super Admin only, archived leads only, with an exact typed lead-code confirmation and a refreshed transactional dependency check.
- Eligible unlinked leads and their activity/follow-up/assignment/custom-field history can be permanently removed. The independent audit keeps lead ID, actor ID, action, timestamp and counts; no typed name or reason is copied into the permanent-deletion audit.
- Linked customer/project, survey, document or other business records block permanent deletion. They are not silently cascade-deleted. The preview lists counts and blockers. Those records must be resolved in their own workspace; archive remains available indefinitely.
- Customer recycle cleanup excludes the minimal lifecycle audit so it remains available after business-record cleanup.
- Bulk Assign, Change status and selected CSV export use server-scoped selected IDs. Max 100 per batch. Assign is Manager/Super Admin only; Sales may change status/export their accessible leads.
- Each mutation is independently validated and committed; result UI identifies successes/failures. Failed IDs remain selected. Contradictions must be reviewed individually and cannot be acknowledged through a batch request.
- Selection hides single-lead buttons and menus in Box/Table/Grid. Filter changes clear selection; selection may span pages.
- Legacy single DELETE now means safe archive; legacy bulk-delete delegates to the same scoped archive service.
- No Flutter changes in this phase. No tests or functional verification scripts were run, per user instruction. Production build is used for deployment.
