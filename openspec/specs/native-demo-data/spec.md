# native-demo-data Specification

## Purpose
Seed demo data through the native event model, owned by a house organization, without legacy concert rows.

## Requirements

### Requirement: House organization

Identity SHALL provide a TicketBox organization so TicketBox-run events have an owner.

#### Scenario: Admin creates a TicketBox event

- **WHEN** an admin opens Create event
- **THEN** TicketBox is available in the organization picker

### Requirement: No legacy seed rows

A fresh local stack SHALL contain no legacy concerts, and the demo seed SHALL create native events covering every lifecycle and sales badge.

#### Scenario: Seeded stack

- **WHEN** the stack starts and the demo seed runs
- **THEN** every event has an organization, and Draft, In review, Scheduled, Live, Ended, Cancelled, On sale, Sold out and Sales closed are each represented
