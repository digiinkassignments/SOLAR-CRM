# Report and lifecycle capability acceptance

18 December 2026. Web/PWA only. No Flutter changes, live Gemini requests, real records, external communications, deployment or production migrations.

`tests/integration/solopsAiReportLifecycleAcceptance.cjs` is an exported callback for the existing isolated API fixture. The verification copy ran the unchanged main API checks plus this callback: **207 assertions passed: 178 preceding checks and 29 additional assertions**. These totals overlap with other API runs and must not be summed. The temporary runner was removed after verification. Machine evidence: `.tmp/solops-ai/report-lifecycle-actual.json`; execution log: `.tmp/solops-ai/report-lifecycle-actual-2.log`.

| Capability | Actual source evidence |
|---|---|
| report_workspace | Saved definitions, lead drill-down and predictive analytics fixed HTTP routes return actual isolated source data |
| saved_report_change | Real definition insert and owned removal verified in SQL; another actor and missing definition denied; invalid catalogue field rejected |
| customer_recycle_view | Real deletion impact and recycle list source reads |
| customer_archive | Source stores `Archived` status and actual recycle record; repeated archive rejected |
| project_archive | Actual project soft-delete flag verified; repeated archive rejected |
| purchase_order_archive | Actual purchase-order soft-delete flag verified; repeated archive rejected |
| invoice_draft_remove | Actual unissued invoice Draft removed; missing draft denied |
| collection_bulk_action | Real reminder links returned without sending; actual collection owner assignment verified; mixed missing IDs rejected |
| manager_company_overview | Existing manager company overview route executes under a synthetic manager JWT; admin cannot use manager-only adapter |
| meeting_delivery_retry | Actual failed email job becomes queued with reset attempts; sent and uncertain jobs stay unchanged; event-version drift invalidates preview |

All actions were executed through the AI preview/explicit-confirm executor and original HTTP source routes. Source roles, report-plan entitlement and own-report restrictions were tested. Creating the calendar prerequisite required the API fixture's synthetic session identity to accompany its existing validated-session flag; the production session service already sets that identity. The meeting retry schema was corrected to use the existing UUID event schema before metadata approval. No production business service was weakened for the tests.

This verifies actual local operation execution, not live language-model selection. These ten new declarations require separate metadata approval and live synthetic acceptance. A positive operation per capability does not certify every source variant, role/state combination or production load characteristic.
