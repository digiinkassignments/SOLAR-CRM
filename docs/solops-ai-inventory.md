# SolOps AI operation inventory

Generated from the explicit backend registry. Presence here is implementation coverage, not end-to-end certification of every workflow. Existing source APIs enforce their own additional permissions and business rules. No arbitrary API/SQL tool is exposed.

| Operation | Category | Roles | Mode | Existing endpoint | Required inputs |
|---|---|---|---|---|---|
| dashboard_overview | overview | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/dashboard/admin | None; conditional validation may apply |
| leads_search | leads | admin, manager, sales | Read | GET /api/leads | None; conditional validation may apply |
| lead_get | leads | admin, manager, sales | Read | GET /api/leads/:id | id |
| lead_history | leads | admin, manager, sales | Read | GET /api/leads/:id/logs | id |
| lead_followups | followups | admin, manager, sales | Read | GET /api/leads/:id/followups | id |
| followups_dates | followups | admin, manager, sales | Read | GET /api/leads/followups/calendar | None; conditional validation may apply |
| lead_sources | leads | admin, manager, sales | Read | GET /api/lead-config/lead-sources | None; conditional validation may apply |
| lead_statuses | leads | admin, manager, sales | Read | GET /api/lead-config/pipeline-statuses | None; conditional validation may apply |
| lead_custom_fields | leads | admin, manager, sales | Read | GET /api/custom-fields | None; conditional validation may apply |
| customers_search | customers | admin, manager, sales, finance, application-manager | Read | GET /api/customers | None; conditional validation may apply |
| customer_get | customers | admin, manager, sales, finance, application-manager | Read | GET /api/customers/:id | id |
| customer_milestones | customers | admin, manager, finance | Read | GET /api/customers/:id/payment-plans | id |
| quotations_search | quotations | admin, manager, sales, finance | Read | GET /api/quotations | None; conditional validation may apply |
| invoices_search | invoices | admin, manager, sales, finance | Read | GET /api/invoices | None; conditional validation may apply |
| projects_search | projects | admin, manager, engineer, application-manager | Read | GET /api/projects | None; conditional validation may apply |
| surveys_search | surveys | admin, manager, engineer | Read | GET /api/surveys | None; conditional validation may apply |
| loans_search | loans | admin, manager, application-manager | Read | GET /api/loans | None; conditional validation may apply |
| subsidies_search | subsidy | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/subsidy/list | None; conditional validation may apply |
| stock_items | stock | admin, manager, finance | Read | GET /api/stock/items | None; conditional validation may apply |
| stock_movements | stock | admin, manager, finance | Read | GET /api/stock/transactions | None; conditional validation may apply |
| stock_alerts | stock | admin, manager, finance | Read | GET /api/stock/alerts | None; conditional validation may apply |
| quotation_get | quotations | admin, manager, sales, finance | Read | GET /api/quotations/:id | id |
| quotation_revisions | quotations | admin, manager, sales, finance | Read | GET /api/quotation-governance/:id/revisions | id |
| invoice_get | invoices | admin, manager, sales, finance | Read | GET /api/invoices/:id | id |
| invoice_history | invoices | admin, manager, finance | Read | GET /api/invoices/:id/billing | id |
| project_get | projects | admin, manager, engineer, application-manager | Read | GET /api/projects/:id | id |
| project_procurement | projects | admin, manager, engineer, application-manager | Read | GET /api/projects/:id/procurement | id |
| project_site_check | projects | admin, manager, engineer, application-manager | Read | GET /api/projects/:id/inspection | id |
| project_installation | projects | admin, manager, engineer, application-manager | Read | GET /api/projects/:id/installation-logs | id |
| project_startup | projects | admin, manager, engineer, application-manager | Read | GET /api/projects/:id/commissioning | id |
| project_final_check | projects | admin, manager, engineer, application-manager | Read | GET /api/projects/:id/final-inspection | id |
| project_handover | projects | admin, manager, engineer, application-manager | Read | GET /api/projects/:id/handover | id |
| project_warranty | service | admin, manager, application-manager | Read | GET /api/projects/:id/warranty | id |
| loan_get | loans | admin, manager, application-manager | Read | GET /api/loans/:id | id |
| subsidy_get | subsidy | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/subsidy/:id | id |
| stock_item_get | stock | admin, manager, finance | Read | GET /api/stock/items/:id | id |
| stock_lots | stock | admin, manager, finance | Read | GET /api/stock/items/:id/lots | id |
| stock_corrections | stock | admin, manager, finance | Read | GET /api/stock/transactions/:id/history | id |
| stock_valuation | stock | admin, manager, finance | Read | GET /api/stock/report | None; conditional validation may apply |
| engineers_lookup | surveys | admin, manager, sales, engineer | Read | GET /api/surveys/engineers | None; conditional validation may apply |
| engineer_availability | surveys | admin, manager, sales, engineer | Read | GET /api/surveys/availability | engineer_id, date |
| employee_lookup | calendar | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/calendar/guests | q, kind |
| calendar_schedule | calendar | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/calendar/schedule | from, to |
| field_workspace | surveys | admin, manager, engineer | Read | GET /api/field-work/workspace | None; conditional validation may apply |
| amc_plans | service | admin, manager, application-manager | Read | GET /api/amc-plans | None; conditional validation may apply |
| calculator_assumptions | calculator | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/calculator/assumptions | None; conditional validation may apply |
| calculator_states | calculator | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/calculator/state-values | None; conditional validation may apply |
| solar_calculate | calculator | admin, manager, sales, engineer, finance, application-manager | Read | POST /api/calculator/calculate | calc_mode, state |
| reports_catalogue | reports | admin, manager | Read | GET /api/reports/explorer/catalog | None; conditional validation may apply |
| report_query | reports | admin, manager | Read | POST /api/reports/explorer/query | dataset, mode |
| billing_summary | reports | admin, manager, finance | Read | GET /api/reports/billing-tax | None; conditional validation may apply |
| announcements_overview | email | admin, manager | Read | GET /api/announcements | kind |
| campaign_get | email | admin, manager | Read | GET /api/announcements/campaigns/:id | id |
| integrations_status | integrations | admin | Read | GET /api/integrations | None; conditional validation may apply |
| notifications | overview | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/notifications | None; conditional validation may apply |
| lead_create | leads | admin, manager, sales | Preview + explicit confirmation | POST /api/leads | customer_name, mobile_number, next_action, next_follow_up_date, next_follow_up_time |
| lead_assign | leads | admin, manager | Preview + explicit confirmation | POST /api/leads/:id/assign | id, assigned_to |
| lead_status | leads | admin, manager, sales | Preview + explicit confirmation | PATCH /api/leads/:id/status | id, status |
| followup_create | followups | admin, manager, sales | Preview + explicit confirmation | POST /api/leads/:id/followups | id, followup_type, next_action, next_follow_up_date, next_follow_up_time |
| survey_book | surveys | admin, manager | Preview + explicit confirmation | POST /api/surveys/schedule | lead_id, assigned_engineer_id, scheduled_date, scheduled_time, site_address |
| procurement_skip | projects | admin, manager, engineer, application-manager | Preview + explicit confirmation | POST /api/projects/:id/procurement/skip | id |
| installation_log | projects | admin, manager, engineer, application-manager | Preview + explicit confirmation | POST /api/projects/:id/installation-logs | id, phase, work_done, progress_percent, log_date |
| invoice_issue | invoices | admin, manager, finance | Preview + explicit confirmation | POST /api/invoices/:id/issue | id, expected_version |
| payment_record | invoices | admin, manager, finance | Preview + explicit confirmation | POST /api/invoices/:id/payments | id, amount, payment_date, payment_mode |
| quotation_duplicate | quotations | admin, manager, sales, finance | Preview + explicit confirmation | POST /api/quotations/:id/duplicate | id |
| quotation_email | email | admin, manager, sales, finance | Preview + explicit confirmation | POST /api/quotations/:id/send-email | id |
| invoice_email | email | admin, manager, sales, finance | Preview + explicit confirmation | POST /api/invoices/:id/send-email | id |
| campaign_pause | email | admin, manager | Preview + explicit confirmation | POST /api/announcements/campaigns/:id/pause | id |
| campaign_cancel | email | admin, manager | Preview + explicit confirmation | POST /api/announcements/campaigns/:id/cancel | id |
| startup_save | projects | admin, manager, engineer, application-manager | Preview + explicit confirmation | PUT /api/projects/:id/commissioning | id, commission_date, commissioning_engineer, panel_output_voltage, ac_output_voltage, overall_result |
| final_check_save | projects | admin, manager, engineer, application-manager | Preview + explicit confirmation | PUT /api/projects/:id/final-inspection | id, inspection_status |
| stock_categories | stock | admin, manager, finance | Read | GET /api/stock/categories | None; conditional validation may apply |
| stock_in_out | stock | admin, manager, finance | Preview + explicit confirmation | POST /api/stock/transactions | item_id, transaction_type, quantity, reference_type |
| loan_create | loans | admin, manager, application-manager | Preview + explicit confirmation | POST /api/loans | customer_id, bank_name, loan_amount_applied |
| invoice_from_quote | invoices | admin, manager, finance | Preview + explicit confirmation | POST /api/invoices | quotation_id, quotation_revision_number, invoice_date |
| invoice_draft | invoices | admin, manager, finance | Preview + explicit confirmation | POST /api/invoices | customer_name, customer_phone, customer_type, invoice_date, base_amount, installation_amount, discount_amount, subsidy_amount, gst_mode, gst_rate |
| meeting_create | calendar | admin, manager, sales, engineer, finance, application-manager | Preview + explicit confirmation | POST /api/calendar/events | title, start, end, color, reminder_minutes |
| meeting_get | calendar | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/calendar/events/:id | id, id |
| meeting_cancel | calendar | admin, manager, sales, engineer, finance, application-manager | Preview + explicit confirmation | POST /api/calendar/events/:id/cancel | id, id, version |
| followup_complete | followups | admin, manager, sales | Preview + explicit confirmation | POST /api/calendar/followups/:id/complete | id, scheduled_at |
| customer_create | customers | admin, manager, finance | Preview + explicit confirmation | POST /api/customers | customer_name, mobile_number, solar_requirement |
| customer_project | projects | admin, manager | Preview + explicit confirmation | POST /api/customers/:id/convert-to-project | id, system_capacity_kw |
| handover_create | projects | admin, manager, engineer, application-manager | Preview + explicit confirmation | POST /api/projects/:id/handover | id, handover_status |
| handover_update | projects | admin, manager, engineer, application-manager | Preview + explicit confirmation | PUT /api/projects/:id/handover | id, handover_status |
| warranty_save | service | admin, manager, application-manager | Preview + explicit confirmation | PUT /api/projects/:id/warranty | id, serial_version |
| service_visit_create | service | admin, manager, application-manager | Preview + explicit confirmation | POST /api/projects/:id/warranty/visits | id, visit_date, technician, status |
| procurement_save | projects | admin, manager, engineer, application-manager | Preview + explicit confirmation | PUT /api/projects/:id/procurement | id, version, rows |
| stock_correct | stock | admin, finance | Preview + explicit confirmation | PUT /api/stock/transactions/:id | id, item_id, transaction_type, quantity, unit_price, reference_type, created_at, edit_version |
| invoice_credit | invoices | admin, manager, finance | Preview + explicit confirmation | POST /api/invoices/:id/credit-notes | id |
| refund_record | customers | admin, finance | Preview + explicit confirmation | POST /api/customers/:id/refunds | id, amount, refund_date, refund_mode |
| quotation_draft | quotations | admin, manager, sales, finance | Preview + explicit confirmation | POST /api/quotations | lead_id, customer_name, customer_phone, customer_type, system_capacity_kw, base_price, structure_installation_cost, discount_amount, subsidy_amount, gst_mode, gst_rate |
| customer_collections | customers | admin, manager, sales, finance | Read | GET /api/customers/:id/collections | id |
| campaign_audience | email | admin, manager | Read | POST /api/announcements/audience | kind, selection |
| announcement_group_create | email | admin, manager | Preview + explicit confirmation | POST /api/announcements/groups | kind, name, contacts |
| campaign_draft | email | admin, manager | Preview + explicit confirmation | POST /api/announcements/campaigns | kind, name, subject, html, selection, audience_hash |
| campaign_send | email | admin, manager | Preview + explicit confirmation | POST /api/announcements/campaigns/:id/send | id |
| campaign_retry | email | admin, manager | Preview + explicit confirmation | POST /api/announcements/campaigns/:id/retry | id |
| whatsapp_template_send | integrations | admin | Preview + explicit confirmation | POST /api/integrations/whatsapp/send-template | to, template, language, consent |
| meta_sync_activity | integrations | admin | Read | GET /api/integrations/meta_ads/workspace | None; conditional validation may apply |
| aisensy_automations | integrations | admin | Read | GET /api/integrations/aisensy | None; conditional validation may apply |
| subsidy_save | subsidy | admin, manager, application-manager | Preview + explicit confirmation | POST /api/subsidy/apply | lead_id, portal_status |
| loan_update | loans | admin, manager, application-manager | Preview + explicit confirmation | PUT /api/loans/:id | id |
| field_task_get | surveys | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/calendar/tasks/:id | id |
| field_task_update | surveys | admin, manager, engineer | Preview + explicit confirmation | PATCH /api/field-work/tasks/:id | id, version, status, next_action, due_date, due_time |
| task_checklist | surveys | admin, manager, sales, engineer, finance, application-manager | Preview + explicit confirmation | PUT /api/calendar/tasks/:id/checklist | id, version, checklist |
| payment_milestones | customers | admin, manager, finance | Preview + explicit confirmation | PUT /api/customers/:id/payment-plans/:invoiceId | id, invoiceId, version, rows |
| meeting_update | calendar | admin, manager, sales, engineer, finance, application-manager | Preview + explicit confirmation | PUT /api/calendar/events/:id | id, id, title, start, end, color, reminder_minutes, version |
| leads_bulk_assign | leads | admin, manager | Preview + explicit confirmation | POST /api/leads/bulk-actions | ids, assigned_to |
| lead_restore | leads | admin, manager | Preview + explicit confirmation | POST /api/leads/:id/restore | id |
| customer_restore | customers | admin | Preview + explicit confirmation | POST /api/customers/:id/restore | id |
| company_info | overview | admin, manager, sales, engineer, finance, application-manager | Read | GET /api/settings | None; conditional validation may apply |

Lead creation also loads current active custom fields and their required/options rules from the tenant database. Interested capacity, On Hold revisit and calculator mode requirements are conditional. Financial, stock and project transitions are delegated to the original services. Registry permissions narrow access; they never expand source API access.
