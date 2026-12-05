# Admin insights

## ADDED Requirements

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
