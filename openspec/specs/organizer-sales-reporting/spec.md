# organizer-sales-reporting Specification

## Purpose
What organizers see about sales for their organization: summaries with previous-period comparison, per-event sold and capacity progress, trends, breakdowns and exports, scoped to the organization and to the member's grants, with money shown only to members who hold FINANCE.

## Requirements

### Requirement: Period comparison

The organizer sales summary SHALL accept `compare=previous` and return the figures of the period of equal length immediately before the selected one, with the same semantics as the Admin summary and in the organization reporting timezone. Without `FINANCE`, money figures of both periods SHALL be omitted.

#### Scenario: Compare with the previous period

- **WHEN** a member with `FINANCE` requests the last 7 days with `compare=previous`
- **THEN** the response includes the previous seven days with net sales, gross sales, refunds, net tickets and orders.

#### Scenario: Comparison without finance

- **WHEN** a member with only `EVENTS` requests a comparison
- **THEN** both periods include ticket counts and no money fields.

### Requirement: Per-event sales progress

`GET /api/organizer/sales/events/progress?eventIds=` SHALL return net tickets and capacity for each requested event of the selected organization to a member with `EVENTS` or `FINANCE`, with no money. Events of other organizations SHALL be ignored.

#### Scenario: Progress for listed events

- **WHEN** the events list requests progress for the events on the page
- **THEN** each known event returns net tickets and capacity, or no capacity when it is unknown.

#### Scenario: Foreign or missing grant

- **WHEN** an id belongs to another organization, or the member has neither `EVENTS` nor `FINANCE`
- **THEN** the foreign id is absent from the result, or the request is denied.

### Requirement: Order list paging, filters and export

The organizer orders list SHALL accept `page`, `size`, `from`, `to` and `q`, interpret dates in the organization reporting timezone, filter before paging and return the total count. A member with `FINANCE` SHALL export the filtered orders as CSV with the same columns as the Admin export, up to 10,000 rows, and a truncated export SHALL carry `X-Export-Truncated`.

#### Scenario: Date range in the reporting zone

- **WHEN** a member filters orders from one date to another
- **THEN** orders created on those local days in the organization zone are listed, and the total matches the filter.

#### Scenario: Export more than the limit

- **WHEN** the filter matches more than 10,000 orders
- **THEN** the CSV has 10,000 rows and `X-Export-Truncated: true`.

#### Scenario: Export without finance

- **WHEN** a member without `FINANCE` requests the export
- **THEN** the request is denied and no file is produced.
