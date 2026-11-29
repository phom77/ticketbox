# Operations workspaces

## ADDED Requirements

### Requirement: No legacy concert screens for admins

The admin workspace SHALL NOT offer legacy one-date concert creation or editing. Old legacy admin URLs SHALL redirect to the admin event directory, and legacy-linked events SHALL open in the admin event workspace like native events.

#### Scenario: Saved legacy link

- **WHEN** an admin opens `/admin/concerts/{id}`, `/admin/ticket-types`, `/admin/guests` or `/admin/artist-bio`
- **THEN** they land on `/admin/events`.

#### Scenario: Legacy write call

- **WHEN** any client calls a removed legacy concert write endpoint
- **THEN** the request fails as not found or method not allowed and no data changes.
