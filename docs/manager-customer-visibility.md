# Manager customer visibility

Managers can list and read all active customers within their authenticated company, including unassigned customers, customers owned by another team, imported customers and converted leads. The default navigation is All Customers; My Customers remains an explicit personal filter. Legacy scope=team bookmarks now use the company directory.

Sales access, tenant validation, lead visibility, assignment rules, edits, conversion and deletion permissions remain unchanged. Customer invoice totals use invoices linked to the authorized customer rather than its current lead owner. Existing project/document and lead-history permissions still apply.

Verification: production build; customer navigation/access unit regressions; isolated MySQL HTTP regression for list/profile/collections, imports, linked converted customers, Sales restrictions, cross-company rejection and unchanged project conversion permissions. No production customer records are modified by QA.
