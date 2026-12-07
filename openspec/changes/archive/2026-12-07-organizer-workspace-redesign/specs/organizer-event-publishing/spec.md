## ADDED Requirements

### Requirement: Duplicate an event as a draft

A member with `EVENTS` SHALL create a new draft event from an existing event of the same organization by giving a title, the first start date and whether to include performances. The draft SHALL copy content, classification, translations, poster and artist biography. Included performances SHALL become drafts with their map, stock pools and ticket types, shifted to the new first date. The copy SHALL NOT reach Ticketing or Check-in before review.

#### Scenario: Duplicate with performances

- **WHEN** a member duplicates an event with three performances and a first start one month later
- **THEN** a new draft event is created with three draft performances moved by one month, keeping their maps, stock pools and ticket types
- **AND** the source event is unchanged.

#### Scenario: Duplicate without performances

- **WHEN** a member duplicates an event without performances
- **THEN** the draft has the content, classification, translations, poster and biography and no performances.

#### Scenario: Invalid request

- **WHEN** the first start is in the past, the title is invalid, or the event belongs to another organization
- **THEN** the request is refused (not found for another organization) and nothing is created.

#### Scenario: Poster independence

- **WHEN** the original event or its copy is deleted
- **THEN** the other event keeps its poster.
