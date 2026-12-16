# Simple project stages

Project forms keep the existing project workspace theme. Legacy stored stage names remain valid; display names are Site Check, Installation, Start-Up, Final Check, Handover, and Warranty and Service. Final Check and Handover are new intermediate lifecycle values. No existing project is moved by deployment.

Site Check save advances to Procurement. Procurement can be skipped, or staff can track the accepted quotation equipment. Any row sent to site advances to Installation once, without moving later projects backward. Companies with active stock items receive stock selection and availability; sending a row records FIFO Stock OUT inside the same project transaction. Saved dispatch IDs and optimistic versions prevent duplicate dispatches. Failed stock movements roll back the checklist and stage. Later rows remain editable.

Daily logs keep people, work, material, photos and nondecreasing progress. Start-Up Passed advances to Final Check. Final Check Passed (legacy stored Approved) advances to Handover; its fields are optional, but a supplied checker name must differ from the Start-Up engineer. Removed controls cannot be submitted through older clients; historical signature/test data remains stored.

Handover Completed requires customer training, app demo and full customer payment. Sign-off Yes/No and paper/photo links are records only. Dates and warranty periods remain in Handover; new PM Surya Ghar projects default to five years of free service, other projects retain the existing one-year default. Existing saved values are retained. Warranty dates are derived on the server and shared with Warranty and Service. No service plan is selected automatically. Procurement and Warranty share serial numbers with revision checks. Service visits record their actor and time in project history.

All successful form saves, skips, visits and stage movements record the authenticated actor and database timestamp in existing project history. No mandatory reason or approval is added. Subsidy tracker stages, receipt validation, payment requirements, masking and role access retain their existing rules.

Validation: 53 targeted unit/API checks; isolated MySQL project workflow and subsidy suites; seven-tab mobile/tablet/desktop browser checks. Integration fixtures create and delete disposable QA databases, never live project records.
