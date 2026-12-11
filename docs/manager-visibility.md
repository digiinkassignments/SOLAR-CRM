# Manager visibility

Managers can read every active customer in their tenant, including directory/search, cards, customer exports and customer reports. Archived/deleted customers remain excluded. Customer mutation ownership checks are unchanged; company-wide reading is explicitly separated from editing. Identity and banking identifiers are masked in Manager customer profiles and exports, and supporting document files are excluded from Manager snapshot exports.

Manager lead access is the union of their own leads, their sales team leads, and leads whose normalised source is Facebook, Instagram, Facebook Ads, Instagram Ads or Meta Ads (the integration source). Source filters, list counts, follow-ups, direct access, activities, reports and exports use this rule. Reassignment keeps the existing active-team salesperson restriction and needs no reason. Other roles retain their ownership rules.

Validation uses a disposable empty tenant schema with synthetic users/customers/leads. It verifies Admin/Manager customer count parity, search, reports, export, outside-team customer write rejection, unassigned and foreign-owner Meta leads, deletion exclusion, unchanged Sales access, follow-ups and actual reassignment without a reason. No production business rows are copied or written during QA.
