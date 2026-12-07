# organizer-demo-data Specification

## Purpose
TBD - created by archiving change organizer-workspace-redesign. Update Purpose after archive.

## Requirements

### Requirement: Organizer seed data

`scripts/seed/organizer.mjs` SHALL create, on top of the bulk seed, organizations, members and data that exercise every organizer screen and state, without credentials in Git.

#### Scenario: Seed an isolated stack

- **WHEN** the seed runs against an isolated Compose project
- **THEN** it creates members for each grant combination, an account without membership, events in each lifecycle and sales state, performances for each selling model, orders in each status with refund requests, statements and reconciliation data, guest lists and pending invitations.

#### Scenario: Repeat run

- **WHEN** the seed runs again
- **THEN** it does not duplicate records and leaves existing data valid.
