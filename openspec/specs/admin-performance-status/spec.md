# admin-performance-status Specification

## Purpose
Show performance state to admins with the same two badges everywhere.

## Requirements

### Requirement: Two canonical badges

Every admin read of an event or performance SHALL include a lifecycle badge (DRAFT, IN_REVIEW, SCHEDULED, LIVE, ENDED, CANCELLED) and a sales badge (NOT_ON_SALE, ON_SALE, SOLD_OUT, SALES_CLOSED) computed by Catalog with one rule set.

#### Scenario: Ended without admin action

- **WHEN** a published performance's end time has passed
- **THEN** every admin screen shows lifecycle Ended and sales Sales closed

#### Scenario: Sale window closed before the show

- **WHEN** the sale end has passed but the performance has not started
- **THEN** lifecycle is Scheduled and sales is Sales closed on every screen

#### Scenario: Consistent counts

- **WHEN** the dashboard counts performances on sale
- **THEN** the count equals the number of Live operations rows with sales On sale or Sold out
