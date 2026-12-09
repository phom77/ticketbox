## ADDED Requirements

### Requirement: Buyer pages use the shared design system

Buyer pages SHALL be built from `components/ui` and `--tb-*` tokens, with no hard-coded colours, in light and dark themes and in English and Vietnamese.

#### Scenario: Switching theme and language

- **WHEN** a buyer switches theme or language on any buyer page
- **THEN** all text, surfaces and status colours follow the choice and no text is clipped or overlaps

### Requirement: Accessible sizing

Buyer text SHALL be at least 14px, interactive targets at least 44px, and keyboard focus visible. Status SHALL never rely on colour alone.

#### Scenario: Narrow screen purchase

- **WHEN** a buyer completes the purchase flow at 390px width
- **THEN** every control is reachable by touch and keyboard and the primary action stays visible

### Requirement: Money is shown in its own currency

Buyer pages SHALL format every amount with the currency returned with the data, and SHALL NOT show service fees, commissions or invented figures.

#### Scenario: All-in price

- **WHEN** a buyer sees a price, subtotal or total
- **THEN** it is formatted in the order's or event's currency and no fee line is shown

### Requirement: Every state is designed

Each buyer route SHALL present loading, empty, error and its domain states (sold out, paused, closed, expired hold, payment failed, cancelled, postponed) with a next action where one exists.

#### Scenario: Expired hold

- **WHEN** a buyer's hold expires on ticket selection
- **THEN** the page explains it and offers a way back to the waiting room
