# Tasks

## 1. Ticketing

- [x] 1.1 Platform scope (null organization) in `SalesReportService` and `JdbcSalesReportStore`; organization breakdown.
- [x] 1.2 `AdminSalesReportController` under `/api/admin/sales` (summary, trend, breakdown, export CSV) with optional filters.
- [x] 1.3 Tests: platform totals equal the sum of organization totals; organization filter equals the organizer report for that organization in the same zone; non-admin denied; large-data timing; `no-store`.
- [x] 1.4 `docs/api.md`, `scripts/ci/java-suites.json` if needed, Ticketing `GLOSSARY.md` (platform sales).

## 2. Web

- [x] 2.1 Admin sales API client and Reports › Sales for admins with organization filter, breakdowns and CSV export.
- [x] 2.2 Overview gross and net tiles (today, last 7 days).
- [x] 2.3 Unit tests for the admin sales view.

## 3. Verification

- [x] 3.1 Ticketing Maven verify and boundary gate; web lint, test and build.
