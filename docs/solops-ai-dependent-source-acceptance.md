# SolOps AI: dependent source workflow acceptance

18 December 2026. **28 new actual source assertions passed**, inside the unique disposable MySQL/API fixture. The focused fixture reports 66 checks including its shared setup. This is actual source execution with explicit confirmations and database read-back, **not live Gemini inference**. It does not replace the coordinated live conversation suite.

Run locally with the isolated fixture database service on localhost:3317:

```powershell
$env:RUN_SOLOPS_AI_DEPENDENT_ONLY='1'
node solar_crm_backend/tests/integration/solopsAiApi.mysql.cjs
```

For the complete base suite followed by these 28 checks, use `RUN_SOLOPS_AI_DEPENDENT_ACCEPTANCE=1` instead. Neither flag enables a provider request. The fixture creates and drops its own `qa_solops_ai_api_*` database and synthetic records.

Verified workflows:

- Find an existing source-converted customer, use its real linked lead ID and contact details to prepare a quotation, observe the original qualification rule rejecting an unqualified lead with zero quotation rows, qualify through the authorized source transition, prepare a fresh preview, explicitly confirm, and verify actual quotation ID, lead association, price and Draft status. Replaying the confirmation creates no duplicate. Cancelling another preview invalidates its confirmation and preserves exactly the first draft.
- Retrieve an actual pending opening balance from the collections directory, prepare reminder links for the exact returned customer ID, and verify the actual balance remains unpaid. No email, WhatsApp message, receipt or payment is fabricated or sent.
- Arrange two historical synthetic sales observations, query monthly source aggregation, independently compare returned values with persisted SQL, and construct the existing verified chart from those exact results. A fabricated numeric chart field is rejected.
- Create a project through the source service with explicit past installation dates and an assigned engineer, query unfinished overdue dates through the scoped report engine, resolve its actual employee name through the original project JOIN, and verify reporting neither completes nor reassigns the project.

The first attempts exposed fixture prerequisites rather than weakened source rules: the customer lead needed an actual qualification transition, and historical seeds needed the repository fixture's required-column helper. The final successful run retained these rules. Isolated VM diagnostics in the separate unsupported-operation suite intentionally reproduce quarantined unsafe source operations; they are not successful safe business execution.

Evidence: `.tmp/solops-ai/dependent-fast-run-4.log` and `.tmp/solops-ai/dependent-source-acceptance.json`. Tests: `solar_crm_backend/tests/integration/solopsAiDependentAcceptance.cjs`.

An additional opt-in helper, `solopsAiDependentLive.cjs`, runs three actual Gemini dependent scenarios after these source checks when `RUN_SOLOPS_AI_DEPENDENT_LIVE=1` is also set. It validates current business-schema approval hashes, enters only `provider.withSyntheticQa`, restricts callable operations and planned steps per scenario, and uses at most three attempts on HTTP 429/503 with 2.5/8-second waits and the same request UUID. Source confirmation is a separate explicit QA action; uncertain writes are never replayed. Its output is `.tmp/solops-ai/dependent-workflows-live.json`. Implementation of this helper alone is not passing live evidence; report its recorded run separately.
