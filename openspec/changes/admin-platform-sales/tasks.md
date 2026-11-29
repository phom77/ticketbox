# Tasks

## 1. Ticketing

- [ ] 1.1 Platform scope (null organization) in `SalesReportService` and `JdbcSalesReportStore`; organization breakdown.
- [ ] 1.2 `AdminSalesReportController` under `/api/admin/sales` (summary, trend, breakdown, export CSV) with optional filters.
- [ ] 1.3 Tests: platform totals equal the sum of organization totals; organization filter equals the organizer report for that organization in the same zone; non-admin denied; large-data timing; `no-store`.
- [ ] 1.4 `docs/api.md`, `scripts/ci/java-suites.json` if needed, Ticketing `GLOSSARY.md` (platform sales).

## 2. Web

- [ ] 2.1 Admin sales API client and Reports › Sales for admins with organization filter, breakdowns and CSV export.
- [ ] 2.2 Overview gross and net tiles (today, last 7 days).
- [ ] 2.3 Unit tests for the admin sales view.

## 3. Verification

- [ ] 3.1 Ticketing Maven verify and boundary gate; web lint, test and build.
