## ADDED Requirements

### Requirement: Access states name the missing grant

When a member cannot open a section, the workspace SHALL name the missing grant (`EVENTS`, `FINANCE`, `MEMBERS` or `ADMISSION`) in the member's language, say which members can grant it, and offer a next action. When another membership of the same account holds the grant, it SHALL offer to switch to that organization.

#### Scenario: Missing grant on a route

- **WHEN** a member without `FINANCE` opens the orders URL
- **THEN** the page names the grant to view orders and revenue, says a member who manages members can grant it, and links back to the dashboard
- **AND** no order data is requested or shown.

#### Scenario: Another organization holds the grant

- **WHEN** the account has `EVENTS` in a second organization and opens an event route in the first
- **THEN** the page offers a button for the second organization.

### Requirement: No organization state

An account without an active membership SHALL see why, and real next steps: open the invitation link from the email, or contact TicketBox for a partner link. The page SHALL NOT offer an Apply button, because the application route needs a token issued by an administrator. A membership load error SHALL offer "Check again" and "Log out".

#### Scenario: Account without membership

- **WHEN** a signed-in account has no active organization
- **THEN** the page lists the invitation and contact steps and "Log out"
- **AND** shows no link that starts an application without a token.

### Requirement: Member activation

A member with `MEMBERS` SHALL deactivate or reactivate another member of the same organization without removing the membership. The system SHALL refuse to change the caller's own status and SHALL refuse to deactivate the last active member holding `MEMBERS`. A deactivated member SHALL lose access on the next request and keep their grants and history. Changes SHALL be audited.

#### Scenario: Deactivate a member

- **WHEN** a manager deactivates another member
- **THEN** the member appears as inactive, their next request is denied, and the audit records actor, target and time.

#### Scenario: Last manager or self

- **WHEN** a manager deactivates themselves, or deactivates the last active member holding `MEMBERS`
- **THEN** the request is refused with a stable error and nothing changes.

#### Scenario: Reactivate

- **WHEN** a manager reactivates a deactivated member
- **THEN** the member regains their previous grants.
