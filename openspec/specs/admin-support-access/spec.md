# admin-support-access Specification

## Purpose
Let platform admins work inside an approved organization as visible, recorded support.

## Requirements

### Requirement: Support access for platform admins

Identity SHALL grant a current platform admin every organization grant on any approved organization in which they are not a member, marked as support access. Member grants SHALL take precedence for admins who are members. Other roles SHALL keep their current access.

#### Scenario: Admin opens an organization's workspace

- **WHEN** a platform admin without membership selects an approved organization in the organizer workspace
- **THEN** organizer requests for that organization succeed with `MEMBERS`, `EVENTS`, `FINANCE` and `ADMISSION`
- **AND** the access response carries `support: true`.

#### Scenario: Organizer without membership

- **WHEN** an organizer requests access to an organization they do not belong to
- **THEN** the request is denied as today.

#### Scenario: Admin role removed

- **WHEN** an admin's role changes away from `ADMIN` during a support session
- **THEN** the next organizer request for that organization is denied.

### Requirement: Manager actions under support access

A platform admin under support access SHALL be able to perform manager-only member actions. Each such action SHALL be audited with a `SUPPORT_` action prefix.

#### Scenario: Admin invites a member as support

- **WHEN** an admin under support access invites a member
- **THEN** the invitation is created and the organization audit records a `SUPPORT_`-prefixed action with the admin as actor.

### Requirement: Visible and recorded support sessions

The web SHALL show a fixed banner naming the organization while an admin acts as support, with a route back to the admin workspace. Identity SHALL record support sessions and list them to platform admins. Organizers SHALL NOT be notified.

#### Scenario: Banner

- **WHEN** an admin works in the organizer workspace under support access
- **THEN** every page shows "Acting for {organization} as TicketBox support" and a "Back to admin" link.

#### Scenario: Session record

- **WHEN** an admin makes organizer requests for an organization over 20 minutes
- **THEN** one support session exists with the start and latest activity
- **AND** a new session starts after 30 minutes without activity.

#### Scenario: Sessions on the admin organization page

- **WHEN** an admin opens an organization in the admin workspace
- **THEN** recent support sessions are listed newest first with admin name, start and last activity.

### Requirement: Admin event creation and editing use the organizer flow

Admin entry points to create or edit an event SHALL open the organizer workflow for the owning organization under support access. Admin changes SHALL use the normal revision and release review, and an admin MAY approve their own submission.

#### Scenario: Admin creates an event for an organization

- **WHEN** an admin chooses "Create event" and picks an organization
- **THEN** the organizer creation wizard opens for that organization under support access.

#### Scenario: Admin self-approves

- **WHEN** an admin submits a release under support access and then approves it in the review queue
- **THEN** the release is approved and both the submitter and the reviewer are recorded.
