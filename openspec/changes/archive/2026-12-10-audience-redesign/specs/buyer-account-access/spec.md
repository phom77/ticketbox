## ADDED Requirements

### Requirement: Order shows payment method and paid time

Buyer order responses SHALL include the order currency, the payment provider once a payment attempt exists, and the paid time once paid. Order history and detail SHALL show them when present.

#### Scenario: Paid order

- **WHEN** a buyer opens a paid order
- **THEN** the page shows the payment method and the time of payment in the order's currency

#### Scenario: Older payload

- **WHEN** a response omits `currency`
- **THEN** the page treats it as VND and still renders
