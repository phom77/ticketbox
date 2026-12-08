# Design

## Context

- `SalesReportService` exposes `summary`, `trend`, `breakdown`, `report`, `events` and `onSale`, each taking `UUID organization` and an organization zone. `JdbcSalesReportStore` filters `sales_ledger.organization_id`.
- `SalesReportController` (`/api/organizer/sales`) takes the organization and zone from `OrganizationAccess`. Money fields need `FINANCE`.
- `/api/admin/**` in Ticketing is protected by `hasRole('ADMIN')` and the platform-access check.
- Organization names live in Identity; the web already loads approved organizations.

## Decisions

- Platform scope = organization `null` in the service and store: the `organization_id` predicate is omitted. All existing definitions (sale and refund rows, provisional rule, buckets) stay.
- Zone: `Asia/Ho_Chi_Minh` for platform scope. With an `organizationId` filter the zone stays `Asia/Ho_Chi_Minh` too, so admin figures are comparable; this is shown in the UI.
- `breakdown` gains an `organizations` list (organization id, gross, refunds, net, tickets sold, orders). The web joins organization names.
- Export: CSV only for admin (UTF-8 BOM, CRLF, same columns as organizer CSV plus organization id).
- Admin responses always include money fields.
- `no-store` cache headers.

## Risks

- Platform queries scan more ledger rows. Reuse existing indexes; add a test with 100,000 rows across organizations and record the time.
