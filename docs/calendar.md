# Calendar and shared scheduling

Deployed to the VPS on 2026-12-03 after owner authorization. Not pushed to GitHub.
Backup: `/var/backups/solar-crm/calendar-1796320358`. Production page hash matched
the release; backend was online and unauthenticated calendar access returned 401.
Read-only schedule queries passed for all available roles in both active tenants.

## Access and navigation

Every role dashboard uses the same compact calendar and Schedule details card. **Expand view** opens the separate `/calendar` page and carries the date, Day/Week/Month view and selected employee. The top navigation has a calendar shortcut; there is no Calendar sidebar entry. Calendar dates are independent of dashboard reporting filters.

Normal users can read their own schedule and meetings they organize or participate in. Only current Admin role ID 1 can select another employee's calendar. All authorization is enforced on the tenant backend using the current database role, not client-supplied permissions. Guest search does not grant access to an employee's private calendar. Lead/customer guest search and selection respect source-record ownership and the existing sales hierarchy.

## Calendar views

- Day/Week: half-hour slots, default 10:00–18:00 IST. Meetings outside these hours extend the visible range. Show full day displays 24 hours. Empty slots prefill a one-hour meeting. Overlapping display items use separate lanes.
- Week: seven columns with internal horizontal scrolling on smaller screens. A day heading opens Day view.
- Month: date boxes and coloured entries; compact mode shows two entries, full page four, then a More link. Date/More opens Day view and + creates a meeting on that date.
- Schedule details lists the same selected-period items. Follow-ups, tasks, completed items and custom meeting colours have a legend.
- The selected period refreshes every 30 seconds while visible, on focus, manually, and after local changes. Selection is retained per user for the dashboard/full-page round trip.

## One shared meeting

`crm_calendar_events` stores one versioned meeting; `crm_calendar_guests` associates participants. Creating in another employee's calendar adds that employee as a participant while retaining the actual organizer. Subsequent edits can remove that participant. Organizer and Admin can edit/cancel; regular participants can view only. Cancelling preserves history but removes the booking from active schedules.

The form supports title, start/end in IST, employees, accessible leads/customers, external email guests, location/link, description, six colours and optional 5/15/30/60-minute reminders. Up to 30 added guests are accepted; duplicates are normalized. External invitations create neither user accounts nor calendar access. The CRM does not generate Google Meet/Zoom links or implement RSVP.

Internal user rows are locked in a consistent order and overlapping meetings are checked inside the booking transaction. Concurrent booking tests verify that one conflicting booking fails. Follow-ups and task deadlines are visual schedule items, not hard booking conflicts. Updates/cancellation require the current version; stale changes return 409.

## Existing follow-ups and tasks

Pending follow-ups are read from the assigned lead's current next-action date/time. Their original follow-up note and creator are used where available. Completing from Calendar updates that original `lead_followups` row (or creates a completion activity if a legacy lead has no matching follow-up row), and clears only the matching current lead next action. A concurrent reschedule returns 409. Completed follow-ups remain visible from the original history. Thirty-minute blocks are display slots, not recorded call durations. Time/note changes continue through the original lead workflow. Legacy records without a saved time appear in a separate Time not recorded section rather than being presented as a confirmed hourly booking.

Task deadlines are read directly from `crm_field_tasks`. Task details open at `/calendar/tasks/:id`, with original assignment, status, next action, remarks and optional checklist. Checklist changes are saved on that same task with version checks. Task outcome updates reuse the existing field-task action dialog/API, including evidence/submission/approval checks. Checking a checklist never automatically completes a task or bypasses evidence review. Project/survey records remain the source of field work and evidence.

No duplicate meeting is created for a follow-up or task. Follow-up synchronization does not automatically send meeting invitation emails; explicitly create a meeting and add the contact when an invitation is needed.

## Notifications and email queue

`crm_calendar_jobs` persists invitation, update, removal, cancellation and reminder jobs inside the meeting transaction. Bell jobs and email jobs are independent. A tenant-aware minute worker is registered by the existing scheduled-notification startup. It claims jobs atomically, ignores superseded versions, persists bell notifications transactionally and sends email in the background. Deactivated internal recipients are skipped.

Email uses the tenant's saved SMTP configuration, with existing platform mail settings as fallback. HTML is escaped and branded; dates/times are IST. Internal guests receive an authenticated CRM link; external guests receive organizer-contact instructions. SMTP acceptance is recorded as **sent/SMTP accepted**, not proof of delivery or recipient acceptance. Queued/failed counts remain visible. Failed sends retry up to three attempts with backoff; organizer/Admin can requeue failed emails. Deterministic Message-ID values help identify retries, but SMTP cannot guarantee exactly-once delivery after a network failure. Already in-flight email cannot be recalled by a later edit.

Working SMTP is required for actual email delivery. Local verification injects a mail transport and sends no real mail.

## Schema and verification

Calendar tables and additive original-follow-up completion columns are prepared idempotently by `services/calendar/core.js`. The optional checklist column on original field tasks is prepared when opening task details. Pending follow-up writes now preserve their supplied next-action text/time on the original follow-up record. Stored meeting timestamps are epoch milliseconds; source DATE/TIME fields are explicitly interpreted as IST.

- `node scripts/calendar-test.cjs`: disposable local MySQL database on port 3317; real route/service tests for visibility, source ownership, shared records, concurrency, conflicts, stale edits, removal/cancellation, completion, task checklists, mail/bell jobs, reminders and retry.
- `node scripts/calendar-ui.cjs`: local Vite on port 4181 with mocked API responses; Day/Week/Month, booking/edit/cancel, guest search, unsaved changes, communication retry, follow-up completion, Expand state, task workspace and six role layouts at mobile/tablet/desktop widths.
- `npm --prefix solar_crm_frontend run build`: frontend production bundle validation.

Existing large-bundle warnings are unrelated to this feature. Calendar schedule APIs cap selected ranges at 62 days and return a truncation warning for unusually large periods, allowing users to narrow to Day/Week.
