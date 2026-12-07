# organizer-workspace Specification

## Purpose
The Organizer workspace (`/organizer/*`): its shell, navigation, access states and screens on the shared Admin design system, so organization members can create and run events, handle orders and refunds, read reports and manage their team.

## Requirements

### Requirement: Organizer shell and navigation

The Organizer workspace SHALL use the shared application shell. Pills SHALL be Dashboard, Events, Orders, Refunds and Reports; Members and Settings SHALL be in the More menu; the organization switcher SHALL be in the top bar; the support banner SHALL stay visible. Items SHALL be shown only when the selected organization grants access. Events SHALL show the number of events with changes requested and Refunds the number of waiting refund requests; an item without data SHALL show no count.

#### Scenario: Member with all grants

- **WHEN** a member holding `EVENTS`, `FINANCE` and `MEMBERS` opens the workspace
- **THEN** all pills and both More entries are shown
- **AND** Events and Refunds show a count only when its value is above zero.

#### Scenario: Member without finance

- **WHEN** a member holding only `EVENTS` opens the workspace
- **THEN** Orders and Refunds are not shown
- **AND** Reports is shown with the sales and operations views the member may open.

#### Scenario: Narrow viewport

- **WHEN** the viewport is narrower than 1024 px
- **THEN** a drawer lists the pills and then the More group, and the organization switcher stays reachable.

#### Scenario: Concert-specific navigation

- **WHEN** a member opens an event
- **THEN** its steps and performance switcher appear inside the page and no second sidebar is shown
- **AND** saved URLs with step and performance parameters open the same step and performance.

### Requirement: Organizer dashboard shows what needs attention

The dashboard SHALL show, from existing data, the work waiting for the organization: events with changes requested, drafts in preparation, refund requests waiting and an incomplete organization profile. Each section SHALL load and fail on its own with a retry. A new organization without events SHALL see a setup checklist.

#### Scenario: Items need attention

- **WHEN** an organization has events with changes requested and refund requests waiting
- **THEN** the panel lists them with the reviewer reason and links that open the review step or the refunds page.

#### Scenario: Section fails

- **WHEN** one dashboard section cannot load
- **THEN** only that section shows an error with "Try again" and the others remain usable.

#### Scenario: Money without finance

- **WHEN** the member lacks `FINANCE`
- **THEN** sales cards show ticket counts only and no money value, including no zero.

### Requirement: Events list shows lifecycle, sales and progress

The events list SHALL show a lifecycle badge and a sales badge for each event, a "content change in review" badge when it applies, the reviewer reason when changes are requested, and sold and capacity tickets. Filters SHALL be shown as removable chips.

#### Scenario: Event in review with a content change

- **WHEN** a released event has a pending content change
- **THEN** its row shows its lifecycle and sales badges and the content-change badge.

#### Scenario: Progress unavailable

- **WHEN** the progress request fails or an event has no known capacity
- **THEN** the row shows the event without a progress bar and the list stays usable.

### Requirement: Shared guidance and controls

Organizer screens SHALL use the shared design-system components: option cards for selling model, map starter and release choice, a date-range popover for periods, shared charts for trends and the confirm dialog instead of browser prompts. Text SHALL be translated in English and Vietnamese and at least 14 px. Money SHALL use its own currency, and no fee, commission or payout figure SHALL appear.

#### Scenario: Unsaved changes

- **WHEN** a member leaves a step with unsaved changes
- **THEN** a confirm dialog asks whether to discard them and offers "Stay" and "Discard".

#### Scenario: Custom period

- **WHEN** a member chooses a custom period in a report
- **THEN** a calendar range popover opens and the period is limited to 1,096 days with a clear message.

#### Scenario: Vietnamese interface

- **WHEN** the member's language is Vietnamese
- **THEN** every organizer string is Vietnamese and amounts keep their currency symbol.

### Requirement: Desktop-first editors on small screens

The map editor and seat assignment SHALL stay desktop-first. Below 1024 px they SHALL explain this and offer the accessible zone and row list route. Other organizer pages SHALL work at 390 px without horizontal page scrolling.

#### Scenario: Phone opens the map editor

- **WHEN** a member opens the map editor on a 390 px viewport
- **THEN** a notice says the editor works best on a larger screen and links to the zone and row list
- **AND** the list route can assign a ticket type to a zone or row.

#### Scenario: Phone opens a list page

- **WHEN** a member opens Orders, Refunds or Members on a phone
- **THEN** rows appear as cards and every action stays reachable.
