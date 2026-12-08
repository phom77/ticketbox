# organizer-event-publishing Specification

## Purpose
Authorized organizers can prepare, preview and publish events in their own organization and continue editing when optional workspace data is unavailable.

## Requirements

### Requirement: Scoped draft and preview

Catalog SHALL allow an organizer with the event management grant to prepare and preview any native or legacy event owned by the selected organization, including draft performances and a staged content revision. Organizer sessions SHALL be able to view published public pages under the same visibility rules as guests.

#### Scenario: Preview is private

- **WHEN** an organizer of A opens the preview of an A event
- **THEN** the organizer sees the buyer-facing content and a preview indicator, while unauthenticated users and users scoped to B receive no draft or staged content.

#### Scenario: Preview a native event before release

- **WHEN** an organizer opens Preview from the native event workspace before any performance is released
- **THEN** the buyer page shows the event content and its draft performances with their schedule and prices.

#### Scenario: View a published event as an organizer

- **WHEN** an organizer visits a published public event page
- **THEN** the page is visible and purchase actions reflect the existing buyer eligibility rules.

### Requirement: Publication readiness and recovery

Catalog SHALL validate publication on the server and report actionable readiness issues. Catalog SHALL expose a newly published event to buyers after Ticketing acknowledges its sale activation version. Check-in synchronization SHALL have its own visible status.

#### Scenario: Event or tier is incomplete

- **WHEN** an authorized organizer requests publication with missing event details, an invalid sale window, no active tier or an invalid active tier
- **THEN** publication is rejected with the failed checks and the event remains a draft.

#### Scenario: Sale activation is committed and then acknowledged

- **WHEN** a valid draft is published
- **THEN** the organizer sees synchronization in progress until Ticketing acknowledges the activation, and the event then appears to buyers under its configured visibility and sale window.

#### Scenario: A receiver cannot acknowledge

- **WHEN** Ticketing is unavailable, an acknowledgment is lost or the publication request is repeated
- **THEN** the saved publication can be retried without creating a second event or changing stock twice, and the organizer can distinguish pending activation from an acknowledged sale.
- **AND** a delayed Check-in acknowledgment is visible independently, including when Ticketing has already acknowledged.

### Requirement: Scoped search and counts

Concert and guest searches SHALL apply authorization and matching filters before computing totals and pagination. Counts shown for a filtered guest list SHALL use the same filters.

#### Scenario: A match is beyond the first unfiltered page

- **WHEN** an organizer searches a large authorized list that includes a match beyond the first page
- **THEN** the match is returned, total counts match the filtered scope, and no item from another organization appears.

### Requirement: Workspace section recovery

The workspace SHALL load basic event information independently of guest, order and Check-in data. Sections available to the caller SHALL surface their own errors and retry controls. The default workspace load SHALL omit AI data.

#### Scenario: One optional request fails

- **WHEN** the order, guest or Check-in request fails while the event request succeeds
- **THEN** authorized event editing remains available, the affected section shows that its data is unavailable, and retry reloads that section.

#### Scenario: Organization changes during a request

- **WHEN** an organizer switches organization with outstanding workspace requests
- **THEN** responses from the previous organization never replace the new workspace or appear in its counts.

### Requirement: Postponement and cancellation handoff

The organizer publishing workflow SHALL route postponement or cancellation that requires operational support to the approved TicketBox workflow. Organizer actions affecting paid orders SHALL require the A4 support and refund policy before they can be enabled.

#### Scenario: Organizer asks to cancel an event with sales

- **WHEN** an organizer attempts to cancel an event with paid orders before the A4 workflow is available
- **THEN** TicketBox directs the organizer to platform operations and commits no cancellation from that organizer action.

### Requirement: Event category from a fixed list

Organizers SHALL choose an event's category from Concerts, Festivals, Sports, Arts & Theater, Comedy and Family, or leave it empty. Catalog SHALL reject any other value.

#### Scenario: Organizer picks a category

- **WHEN** an organizer saves an event with the category Sports
- **THEN** Catalog stores `sports` and the event appears under Sports in buyer discovery

#### Scenario: Unknown category is sent

- **WHEN** a client sends the category `opera-gala`
- **THEN** Catalog rejects the request with a translated validation error and stores nothing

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
