# Admin platform sales

## Why

Admins have operational and reconciliation reports but no sales figures across organizations. The live sales report (ADR 0005) is organizer-scoped under `/api/organizer/sales`. Platform operators need gross, refunds and net across TicketBox ([admin workflow audit](../../../docs/product/admin-workflow-audit.md), decision 5).

## What Changes

- **Ticketing admin endpoints** `GET /api/admin/sales/summary`, `/trend`, `/breakdown` and `/export` (platform admin), with an optional `organizationId`, `eventId`, `performanceId` and a date range. They reuse the sales ledger definitions; the organization filter is optional instead of required.
- **Breakdown by organization** in addition to the existing event, performance, ticket type and provider breakdowns.
- **Reporting timezone:** `Asia/Ho_Chi_Minh` for the platform view.
- **No fee or commission figures.**
- **Web:** Reports › Sales for admins: summary tiles, trend, breakdowns by organization, event and provider, an organization filter, and CSV export. The Overview shows today and last-7-days gross and net.

## Capabilities

### New Capabilities

- `admin-platform-sales`: platform-wide sales reporting for admins.

### Modified Capabilities

None.

## Impact

- **Ticketing:** `SalesReportService` and its store accept a null organization for platform scope; organization breakdown; `AdminSalesReportController`; exporter; tests; `docs/api.md`.
- **Gateway:** `/api/admin/sales` already falls through to Ticketing; confirm.
- **Web:** `api/sales.ts` admin functions, `OperationsReportsPage` Sales view for admin, Overview tiles, en/vi catalogs.
