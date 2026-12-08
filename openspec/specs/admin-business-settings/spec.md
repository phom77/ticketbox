# admin-business-settings Specification

## Purpose
Let admins change audited business settings and read system health in plain language.

## Requirements

### Requirement: Editable business settings

Platform admins SHALL view and change business settings in the owning service, validated by type and range, with every change audited.

#### Scenario: Change unpaid order expiry

- **WHEN** an admin saves unpaid order expiry as 20 minutes
- **THEN** orders created afterwards expire 20 minutes after creation, existing orders keep their expiry, and the change is recorded with the admin and time

#### Scenario: Out of range

- **WHEN** an admin saves an admission capacity of 0
- **THEN** the save is rejected with the allowed range

#### Scenario: Non-admin

- **WHEN** an organizer calls a business settings endpoint
- **THEN** the request is denied

### Requirement: Plain-language System status

Platform admins SHALL see the health of external integrations without environment variable names, hosts or secrets.

#### Scenario: Poster storage missing

- **WHEN** poster storage is not configured
- **THEN** System status shows "Not configured" and explains that organizers cannot upload posters
