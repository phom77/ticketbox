# Admin insights

## ADDED Requirements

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
