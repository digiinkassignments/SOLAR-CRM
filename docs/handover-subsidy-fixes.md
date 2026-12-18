# Handover and manual subsidy project milestones

18 December 2026. Web/PWA and backend only; Flutter unchanged.

- Handover Done By accepts an actual custom name (up to 100 characters), saves
  it with the handover and preserves existing names when reopening old records.
  Hardcoded people are removed.
- Plant Training Given and App Demo Given use visible Pending / Partial /
  Completed radio controls. Completed handover still requires both Completed
  and full customer payment. No signature requirement is introduced.
- Existing project editors can select Subsidy Applied or Subsidy Received using
  Change stage or the existing next-stage action. Completed handover and subsidy
  applicability checks remain. Notes are optional; the stage log records that
  the change was manual. The actual tracker, receipt amount/date/UTR and financial
  notifications are not fabricated by a manual project milestone.
- Automatic Subsidy Tracker advancement remains. Ordinary sync with an incomplete
  tracker does not undo a manually set subsidy milestone. Explicit tracker credit
  correction retains its existing protected reopen behavior. New projects cannot
  start at a completed handover/subsidy/warranty milestone.

Verification: 40 focused stage/subsidy/AI contract tests; 10 actual isolated local
MySQL/controller/model checks; 24 handover browser checks at 390/768/1440px; 14
manual stage browser checks at 390/1440px. Browser APIs are mocked; actual database
execution is verified separately. Production frontend build passed. No production
data change or migration is needed. Deploy source hashes with backup, preserve old
hashed assets, restart backend, wait for authenticated API readiness and smoke-test
both tenant domains. Existing permissions and payment/credit validations remain.
