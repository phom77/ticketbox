# Admin insights

## ADDED Requirements

### Requirement: Catalog insights

The Catalog service SHALL give platform admins event and performance analytics for the dashboard and reports
without repeating Ticketing sales figures.

#### Scenario: Lifecycle counts

- **WHEN** an admin reads `GET /api/admin/insights/catalog`
- **THEN** `eventsByLifecycle` and `performancesByStatus` contain every state, with zero when empty, and each event is counted once under its directory status

#### Scenario: Totals

- **WHEN** an admin reads the insights
- **THEN** `totals` returns events, performances, organizations with at least one published event and performances starting in the next 7 and 30 days

#### Scenario: Zero-filled series

- **WHEN** an admin requests `from`, `to` and `groupBy=day|week`
- **THEN** `series` has one point per bucket in the period in `Asia/Ho_Chi_Minh`, with `eventsCreated`, `eventsPublished` (first publication only) and `performancesStarting`

#### Scenario: Invalid request

- **WHEN** the period is reversed, longer than 366 days, malformed, or `groupBy` is unknown
- **THEN** the service answers 400

#### Scenario: Not an admin

- **WHEN** a caller is not a platform admin
- **THEN** the request is refused by the `/api/admin/**` rule
