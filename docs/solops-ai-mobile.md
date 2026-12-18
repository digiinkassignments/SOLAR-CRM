# SolOps AI native mobile integration

The existing Flutter application uses its existing `ApiClient`, authentication provider, workspace header, role shells and Material theme. The SolOps AI button is present in Admin, Manager, Sales, Engineer, Finance and Application Manager shells. Existing lead Copilot entry opens the same native panel with lead context.

## Implemented behavior

- Native right-side panel, capped at 620 logical pixels, full width on small screens; keyboard-aware composer.
- Private server conversation history, title search, rename/delete, earlier-message paging and retained selected conversation.
- Draft text persists when the panel is closed within the same authenticated session. Session generation changes discard saved text and conversation identity, prevent further requests and discard late API responses using the existing client guard. Drafts are memory-only; process restart does not retain unsent text.
- Actual server action cards, missing fields (including nested custom fields), enum choices, typed numeric/JSON input and exact payload-hash confirmation. Physical/financial attestations remain explicit. No client-side execution simulation.
- Safe text, verified tables/numeric charts, details and controlled CRM record navigation. No model HTML or JavaScript execution.
- Saved workflow progress uses the backend conversation workflow endpoints. Continue is available only while active; cancellation is available while active or blocked. Completed/cancelled workflows cannot be resumed from the UI. Cancelling does not roll back completed business operations.
- Stop/close cancels the client request. The user is instructed to check history/source records before retrying an interrupted operation; uncertain writes are protected by server confirmation/idempotency rules.

## Voice and platform limits

The company voice setting controls microphone menu visibility. Android has a dedicated microphone language menu (English and Hindi / Hinglish) using the installed system speech-recognition activity over a MethodChannel. It requests offline recognition as a preference, not a guarantee; the installed system recognizer controls its privacy and permissions. SolOps receives only the returned transcript, which enters the editable composer and is never sent automatically. Cancellation, unavailable recognizer and permission failures retain typed input. The CRM does not record/store audio or add a third-party speech dependency. iOS currently uses typed/keyboard-dictation fallback. Spoken responses are not implemented.

The client uses the non-streaming JSON form of the agent endpoint. Browser progress streaming is not reproduced as native token streaming. No physical Android/iOS device or emulator interaction has been performed in this verification. iOS archive/signing requires macOS and is unverified.

## Local validation

Widget tests use synthetic objects and mocked callbacks; they do not call Gemini or production CRM.

- Baseline full native suite before adding speech cases: **63 passed** (`flutter-tests-direct.log`).
- Final AI-specific widget suite including two speech-channel cases: **7 passed** (`flutter-ai-tests-verified.log`).
- Final source-wide static analysis (`dart analyze lib test`): **No issues found** (`flutter-source-analyze.log`).
- Post-speech full suite: **54 passed, 4 file-load timeouts** during an execution-host wall-clock gap (12-minute timeout reports; no assertion failures). All four affected files were rerun: **11 passed** (`flutter-timeout-retry.log`). These constitute **65 final tests passing across the full run plus targeted recovery**, not one clean uninterrupted 65-test run. Counts overlap the separate 7-test AI suite and must not be added together.
- Android release build did not complete within the initial time bound. An existing `app-release.apk` dated 23 November 2026 is stale and is not evidence of this feature build. Offline Kotlin diagnosis under system JDK25 failed before app compilation (`25.0.1`); JDK21 offline `:app:compileDebugKotlin` succeeded (198 tasks: 11 executed, 187 up-to-date); Kotlin-only verification also succeeded (197 tasks: 4 executed). The full debug Flutter/Kotlin path compiled with the final speech bridge. JDK21 offline `:app:assembleRelease` then succeeded in 10m51s (483 tasks: 49 executed, 434 up-to-date), producing a fresh 84,526,332-byte APK under `build/app/outputs/apk/release/app-release.apk`. Final incremental release verification after voice settings visibility and style changes also succeeded in 5m02s (483 tasks: 34 executed, 449 up-to-date). Final APK SHA-256: `26ebaec82300fe14378525fdc424dc0bc759e7286a2fd936fb8f7821a09aa4b9`. No distribution was performed.

Logs are under `.tmp/solops-ai/` (not committed). An APK build is compilation evidence, not device interaction evidence.

No deployment or GitHub push is performed by this work. Backend additive AI tables and explicit administrator enablement must be reviewed separately before rollout.

Final targeted AI source/test static analysis was rerun after all native changes: No issues found (`flutter-ai-analyze-verified.log`).
