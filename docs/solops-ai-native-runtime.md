# SolOps AI: native runtime verification

18 December 2026. Local synthetic QA. **Partial runtime evidence; native acceptance is incomplete.**

The earlier ADB-offline diagnosis was premature: retained logs showed a previous guest completed boot after about 236 seconds. The later workspace-owned Solops_QA_Phone completed boot in about 92 seconds; sys.boot_completed returned 1. A fresh debug APK built in 373.2 seconds, installed successfully and launched with the local-only QA API on port 4209. Only this owned emulator was stopped after investigation; other devices and user AVDs were untouched.

The persistent fixture uses an isolated qa_solops_ai_auth database on localhost:3317, actual password login, persisted sessionGuard and source business handlers. Six synthetic role accounts exist. External delivery/inference are blocked. The deterministic local provider is not live Gemini. No production records or login were used.

Observed admin journey: workspace verification, password login, authenticated dashboard, global AI navbar icon, narrow-layout panel, submitted read, actual lead-search response, expandable table with actual fixture IDs/names and private conversation history. Screenshots: .tmp/solops-ai/native-admin-results.png and native-admin-history.png. These observations do not certify six roles.

The automated role harness is not green. Android System UI intermittently displayed an ANR dialog; UIAutomator returned null roots during keyboard/location transitions. Optional location access was denied. No permission was expanded. Admin runtime was completed by inspecting live screen state, but unattended role coverage remains locally investigable. The emulator was stopped to reduce host load.

The debug QA origin accepts only localhost, 127.0.0.1 or Android alias 10.0.2.2, an explicit port and /api. Release ignores overrides. Three origin guard tests passed earlier. Final coordinated mobile tests/release build remain pending. The installed debug APK predates the latest upload uncertainty change.

Native evidence currently supports photos through the existing picker and private survey/own-field-draft services; bytes never go to Gemini. Native PDF selection, upload runtime, custom dropdowns, confirmations, dependent workflows, charts/navigation, Hindi/Hinglish/voice and identity/late-response isolation remain acceptance work. iOS runtime/archive requires macOS/Xcode and an authorized simulator/device.
