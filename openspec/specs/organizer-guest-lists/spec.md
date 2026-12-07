# organizer-guest-lists Specification

## Purpose
How organizers manage a performance's guest list: importing from CSV with a downloadable template, adding a single guest, and seeing who has checked in, with Check-in owning the entries and admission decisions.

## Requirements

### Requirement: Add one guest

A member with `EVENTS` SHALL add a single guest to the guest list of a released performance of their organization, using the same fields, validation and duplicate rules as the CSV import. The entry SHALL be audited and appear in the list with the other guests.

#### Scenario: Add a valid guest

- **WHEN** a member submits a guest with a valid phone number and name
- **THEN** the guest is added and can be checked in at the door.

#### Scenario: Duplicate or invalid guest

- **WHEN** the guest repeats an existing entry or fails validation
- **THEN** the request is refused with the same error as an import row and nothing is added.

#### Scenario: Performance not released

- **WHEN** the performance is a draft or belongs to another organization
- **THEN** the request is refused and the guest list is unchanged.

### Requirement: Guest list CSV template

The web app SHALL offer a static CSV template with the import's columns and an example row, next to the import control.

#### Scenario: Download template

- **WHEN** a member chooses "Download CSV template"
- **THEN** a file with the import's header row downloads without calling an API.
