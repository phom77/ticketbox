# Admin platform settings

## ADDED Requirements

### Requirement: Read-only platform configuration

Platform admins SHALL see the platform's non-secret configuration grouped by area, with the source of each value. Secrets SHALL never be returned or shown.

#### Scenario: Admin opens Settings

- **WHEN** a platform admin opens Settings
- **THEN** Finance shows the editable USD exchange rate and the other sections show read-only values with their environment variable names and a note that changes need a deployment.

#### Scenario: Secrets stay hidden

- **WHEN** a service settings endpoint responds
- **THEN** it contains no keys, secrets, tokens, passwords or connection strings.

#### Scenario: Non-admin

- **WHEN** an organizer calls `/api/admin/settings/catalog`
- **THEN** the request is denied.
