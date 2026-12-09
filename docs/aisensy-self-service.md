# AiSensy automation workspace

Company Admins use Settings > AiSensy WhatsApp > Add automation. Each company saves its own encrypted API Campaign key. Approved templates must first have LIVE API campaigns in AiSensy; provider templates are not imported automatically.

## Client setup
1. Add automation and give it a team-friendly name.
2. Select a supported CRM trigger: new lead, survey booked, survey rescheduled, day before survey, survey day, lead follow-up due, customer conversion, or invoice payment. Existing combined booking/reschedule mappings remain available for compatibility.
3. Paste the exact LIVE API campaign name. Map numbered template variables using the available CRM fields, or use fixed text. Changing a trigger may require changing its variables.
4. Upload an image for IMAGE templates. JPG/PNG/WebP up to 5 MB and 25 megapixels are decoded, resized and stored as metadata-stripped JPEG under the authenticated company ID and a random filename. URLs are public for delivery; do not upload private documents.
5. Choose an IST reminder hour where applicable. Save as a disabled draft, select that automation in Test your campaign and send to an agreed test recipient. Testing works with the main switch off.
6. Enable the automation, keep the main Automatic WhatsApp sending switch on, and save. Verify a real CRM event on a test lead before using the campaign for customers.

Up to 50 saved automations per company, with one enabled automation per CRM trigger. To replace an automation, turn the existing one off first. To split an existing combined survey mapping, change its trigger to Survey booked, then add a separate Survey rescheduled automation. No new campaign is automatically enabled by deployment.

## Event behaviour
New lead confirmation runs once per new lead. Engineer-based variables wait for an active engineer with a valid phone, using the scheduled survey engineer first, otherwise a lead assignee with Engineer role. Survey confirmations and reminders recheck the latest schedule and active lead before sending. Obsolete queued schedules are discarded. Rapid booking/rescheduling events are coalesced to the latest survey event.

Day-before and survey-day reminders run at the chosen IST hour for upcoming scheduled visits only. Enabling a reminder after its hour can include still-upcoming visits today/tomorrow. Lead follow-up due uses the open lead's next follow-up date, exact time and next action; it applies to all lead follow-up tasks, not only tasks named Call. It sends once for that scheduled date/time, only on the due IST day, and does not replay tasks already overdue when enabled. Closed/deleted or changed follow-ups are discarded. Conversion applies to newly created active customer records originating from leads. Payment applies to each newly recorded invoice payment.

New/newly enabled rules start at current event maxima. Adding a draft preserves existing rules' cursors and pending messages. Editing/disabling/removing a rule cancels its pending messages, while unrelated rules continue. Already submitted messages cannot be recalled. Outcomes marked unknown are not automatically retried, avoiding duplicate deliveries. Accepted means provider acceptance; delivery must be checked in AiSensy/WhatsApp.

Legacy settings are presented as automation entries without changing stored credentials or campaigns. Existing histories and deduplication keys are retained. Saving the new form transitions that company to rule-based processing. No lead/survey mutation is required by this migration.

Only company Admins configure/upload/test; mismatched tenant tokens and Managers are rejected. CRM business tables are read by this integration, with automation state isolated in the company's crm_aisensy_* tables. Public media is intentionally public. WhatsApp quick-reply buttons do not update CRM; inbound button callbacks, custom arbitrary code triggers, and Meta template import are outside this release.

## Verification
Focused unit checks cover validation, fixed text, conflicting triggers, media and credentials. Disposable MySQL/API checks cover all trigger families, legacy behaviour, duplicate prevention, assignment waiting, reminder timing, stale/cancelled surveys, unchanged queues on draft creation, rule removal, encryption context, role/tenant isolation, and real image processing. Provider calls are mocked; no live customer messages are sent by automated QA. Browser checks cover Add, image upload, save, manual test while disabled, a second reschedule rule, removal, secret masking, and mobile/desktop layouts. Production build and deploy guards verify existing flow files and live settings remain unchanged.
