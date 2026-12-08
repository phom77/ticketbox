# admin-platform-sales Specification

## Purpose
Report sales across all organizations to platform admins.

## Requirements

### Requirement: Platform sales report

Ticketing SHALL provide platform admins with gross sales, refunds, net sales, orders and tickets across all organizations from the sales ledger, with optional organization, event, performance and date filters, a trend, breakdowns by organization, event and payment provider, and a CSV export. It SHALL NOT show fee or commission figures.

#### Scenario: Admin opens Reports › Sales

- **WHEN** a platform admin opens Reports › Sales for the last 30 days
- **THEN** the page shows gross, refunds and net across TicketBox, a trend, and breakdowns by organization, event and provider in `Asia/Ho_Chi_Minh`.

#### Scenario: Organization filter

- **WHEN** the admin filters to one organization
- **THEN** the figures equal that organization's sales report for the same range and zone.

#### Scenario: Export

- **WHEN** the admin exports the report
- **THEN** a CSV with the filtered rows downloads.

#### Scenario: Non-admin

- **WHEN** an organizer calls `/api/admin/sales/summary`
- **THEN** the request is denied.

### Requirement: Sales on the admin overview

The admin overview SHALL show gross and net sales for today and the last 7 days, linking to Reports › Sales.

#### Scenario: Overview tiles

- **WHEN** an admin opens the overview
- **THEN** today's and the last 7 days' gross and net appear with a link to the full report.
