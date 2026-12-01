# Quotation equipment: Phase 2

Implemented locally on top of Phase 1:

- Nearest whole panel count suggestion from entered system kW and panel Wp. The user applies the suggestion or enters a different integer; no hidden count is saved.
- Summary shows entered system kW, panel count × Wp = panel kWp, and independent inverter kW.
- Capacity mismatch, inverter/panel ratio outside company limits, and single-phase capacity over 5 kW are warnings, not issuing blockers.
- User confirms the exact numeric summary and phase. Changes invalidate the previous confirmation. Required before issuing; incomplete drafts can be saved with unspecified equipment, but explicit zero/negative/invalid values are rejected.
- Backend checks matching confirmation on create/update and Draft-to-issued quick status transition, persists the confirmed values, and prevents stale confirmation reuse for different values.
- Company ratio settings in Settings → Sales workflow: inverter kW / panel kWp. Initial min 0.8 and max 1.5, editable only by Super Admin; authenticated quotation roles can read.
- Storage precision validated to prevent silent decimal rounding of confirmed values.

Validation: backend syntax checks and frontend production build passed. Functional testing was not run, per the user's earlier instruction. No VPS deployment performed.

Not included here: BOM review step, final saved-BOM PDF renderer, historical mismatch report. Existing issued PDFs are not retroactively blocked or modified by this phase.
