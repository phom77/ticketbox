# admin-insights Specification

## Purpose
Give platform admins the dashboard figures, directories, exports and order history they need to run support.

## Requirements

### Requirement: Dashboard metrics

Platform admins SHALL get sales figures with the previous period, sell-through per performance and payment health per provider.

#### Scenario: Seven-day comparison

- **WHEN** the dashboard requests the last 7 days with `compare=previous`
- **THEN** the response contains the period figures and the 7 days before it

#### Scenario: Abandoned checkouts

- **WHEN** an order expires after its payment was initiated
- **THEN** payment health counts it as abandoned for its provider

### Requirement: Order timeline and ticket audit

The admin order view SHALL show a chronological timeline, and every admin ticket status change SHALL record the actor, reason and previous status.

#### Scenario: Ticket voided by an admin

- **WHEN** an admin changes a ticket to cancelled with a reason
- **THEN** the order timeline shows the change with the admin, the reason and the time

### Requirement: Directory filters

Admin users and notifications lists SHALL support search and filters, and the organizations list SHALL include member count and status.

#### Scenario: Find a buyer's orders by email

- **WHEN** an admin searches orders by a buyer's email
- **THEN** only that buyer's orders are listed

### Requirement: Orders export

Platform admins SHALL download the orders that match the directory filters as CSV.

#### Scenario: Export a filtered directory

- **WHEN** an admin exports orders with `status=PAID` and a date range
- **THEN** the CSV lists only those orders, newest first, with reference, created and paid time, buyer email,
  event, performance, provider, status, ticket count, total and currency

#### Scenario: Large export

- **WHEN** more than 10,000 orders match
- **THEN** the export contains the newest 10,000 and the response header `X-Export-Truncated: true`

### Requirement: Resend tickets

Platform admins SHALL send a paid order's tickets email again without changing the order or its tickets.

#### Scenario: Resend to the buyer

- **WHEN** an admin resends tickets for a paid order with valid tickets and gives a reason
- **THEN** a new order-confirmed notification command is published, and the order timeline shows the resend
  with the admin, the reason and the time

#### Scenario: Order without valid tickets

- **WHEN** the order is not paid or none of its tickets is valid
- **THEN** the request fails with 409 `TICKETS_NOT_RESENDABLE` and nothing is published

#### Scenario: Repeated resend

- **WHEN** the same order was resent less than two minutes ago
- **THEN** the request fails with 429 `RESEND_TOO_SOON`

### Requirement: Order currency

Admin order responses SHALL include the order's currency code.

#### Scenario: Directory row

- **WHEN** an admin lists orders
- **THEN** each order includes `currency`

### Requirement: Refund request directory details

The admin refund request list SHALL include the buyer's email, the order's payment provider and currency.

#### Scenario: Waiting refund request

- **WHEN** an admin lists refund requests waiting for a decision
- **THEN** each row includes `buyerEmail`, `provider` and `currency`, and `buyerEmail` is empty when Identity cannot be reached

### Requirement: User directory details

The admin user list SHALL include the last successful sign-in time and the user's organizations.

#### Scenario: Organizer who signed in

- **WHEN** an organizer signs in and an admin then lists users
- **THEN** the organizer's row shows `lastSignInAt` at that sign-in and their organizations with role

#### Scenario: Sign-in time cannot be stored

- **WHEN** recording the sign-in time fails
- **THEN** the sign-in still succeeds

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
