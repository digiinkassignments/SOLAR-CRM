# Solar calculator fixes — review

Implementation follows Solar_Calculator_Fix_Report_Developer_Spec.pdf (11 December 2026). The owner's approved follow-up replaces the older Section 5 defaults. State data not yet supplied is explicitly identified as missing.

## Behavior

- A single server engine calculates results; the independent browser engine was removed. Requests require login. Existing page layout, tabs and editable tariff control remain.
- Recommended size is unchanged. Whole panels determine installed DC size, generation, EPC estimate, inverter, roof clearance, savings and payback. A supplied roof limits whole panels; no roof input means no roof constraint badge. The badge states the capacity shortfall.
- Bill saving is capped at the supplied bill. Annual saving is monthly saving times twelve, with paise precision. Cash flow starts with that annual saving and caps later savings against the bill escalated at the displayed rate.
- Summary, print and sharing disclose the subsidy timing and cash-flow assumptions. Environmental results use the same degraded 25-year generation as cash flow.
- Every logged-in role can open the calculator and edit state values inside it. Company state settings are isolated, revision-checked and audited with before/after values, user ID and timestamp. Existing lead-record access scopes remain.
- Calculator and new quotations read the same state table. New quotations store the state/source/revision and financial assumptions in their pricing snapshot. Existing quotation amounts are not recalculated when state values change; pricing snapshot rebuilds preserve the saved solar estimate.

## Approved data workflow and assumptions

Management approved Global Solar Atlas (World Bank / Solargis) PVOUT for a state capital/main city as the interim generation source. The user will supply actual state values; none have been invented or fetched as an assumed state average. State generation entries remain blank until supplied and resolve to the editable existing national fallback (1484.35 units/kW/year), visibly labeled "National default used". All 36 state/UT rows exist. Tariff benchmarks remain editable; the state SERC tariff order is the approved verification reference. Row fields include reference city, generation source, tariff source, review reference, editor and updated timestamp. Missing state tariffs also use national defaults. The national row requires complete values; individual state fields may be blank.

Approved company defaults: **4% annual tariff increase, 0.5% annual panel degradation, five free maintenance years**. Annual maintenance after free years is **blank/null** by default. Blank means no maintenance deduction and the exact note "Maintenance cost not included". An explicit zero is a supplied zero, not a missing value. When supplied, the recurring annual amount starts in the first year after the free period (year six with defaults). The cash-flow table separates maintenance and net annual savings.

Every logged-in user can edit these assumptions inside the 25-year cash-flow tab. Settings persist per company, use revision conflict checks and before/after edit history, and are included in calculation/quotation snapshots. State data may be supplied later: the owner explicitly authorized continued operation with the national-default notice until then. The source selection is approved; the outstanding state data has not been represented as populated.

## Environmental references

- [CEA CO2 Baseline Database v22 user guide, August 2026](https://cea.nic.in/api/cdm-report-version/view-pdf/en/82), Table S, FY2025–26: weighted average including renewables and captive injection, adjusted for cross-border transfers, **0.675 tCO2/MWh = 0.675 kgCO2/kWh**. The estimate holds this factor constant over 25 years and discloses that assumption; it is not a certified carbon-credit calculation.
- [US EPA equivalencies methodology](https://www.epa.gov/energy/greenhouse-gas-equivalencies-calculator-calculations-and-references): illustrative seedlings grown for ten years, **0.060 tCO2 per seedling**. This is labeled as an illustrative equivalent, not an India-specific tree sequestration forecast.

## Verification

- `node --test solar_crm_backend/tests/solarCalculatorEngine.test.js solar_crm_backend/tests/portalRoles.test.js solar_crm_backend/tests/quotationCrud.test.js solar_crm_backend/tests/quotationGstPolicy.test.js solar_crm_backend/tests/quotationSubsidySync.test.js`
- `RUN_CALCULATOR_QA=1 QA_ENV_PATH=<local QA env> node solar_crm_backend/tests/integration/calculatorFix.mysql.cjs` — creates two empty isolated QA databases, exercises persistent settings/history and authenticated APIs, then drops both. Never run against a database user lacking permission to create isolated QA databases.
- `node scripts/calculator-fix-ui.cjs` — mocked API responses from the real engine, state editing, installed capacity, four tabs, 390/1440px layouts; requires Vite on localhost:4198.
- Production frontend build.

Deployed to the owner-authorized VPS on 11 December 2026 after 50 isolated VPS MySQL/API checks. All 14 nondeleted tenant databases were backed up before initializing state/assumptions tables. Source and frontend were backed up at `/var/backups/solar-crm/calculator-fix-1796972004`. Live site/protected-route checks passed and all eight PM2 apps remained online. Git publication contains calculator changes only; existing unrelated mail/calendar work remains outside this commit.
