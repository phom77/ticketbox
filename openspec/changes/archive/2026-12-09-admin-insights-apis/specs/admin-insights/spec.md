# Admin insights

## ADDED Requirements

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
