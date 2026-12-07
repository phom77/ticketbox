# Design

## Context

- **Shell:** Admin uses `AppShell` through `AdminShell`: pills, a More menu, utilities, a banner, account links, a user-selectable top bar or sidebar, and a drawer below 1024 px. Organizer, Staff use `OperationsLayout`.
- **Grants:** `EVENTS`, `FINANCE`, `MEMBERS`, `ADMISSION` are organization-wide. Guards are `RequireOrganizationMembership`, `RequireOrganizationGrant` and `PerformanceEventAccess`. The event access help is the best existing locked-state pattern.
- **Data that exists:** event directory with `lifecycle` and `sales`; sales summary, trend, breakdown, on-sale and upcoming; refund request list with `totalElements`; reconciliation and statements; check-in summary.
- **Gaps (brief section 3.12):** KPI comparison, per-event sold/capacity, organizer order export, order date filters, duplicate event, single-guest add, member deactivation.
- **Mockups:** `docs/design/stitch/organizer/*`, mapped and annotated in `docs/design/README.md`.

## Decisions

### Navigation and shell

| Slot | Item | Route | Grant | Count |
|---|---|---|---|---|
| pill | Dashboard | `/organizer` | any | none |
| pill | Events | `/organizer/events` | EVENTS | changes requested (`event-directory?status=CHANGES_REQUESTED&size=1` total), warning |
| pill | Orders | `/organizer/orders` | FINANCE | none |
| pill | Refunds | `/organizer/refund-requests` | FINANCE | waiting (`refund-requests?status=REQUESTED&size=1` total), info |
| pill | Reports | `/organizer/reports` | EVENTS or FINANCE | none |
| more | Members | `/organizer/members` | MEMBERS | none |
| more | Settings | `/organizer/settings` | any | none |

- Items the member's grants do not allow are hidden. Counts load without blocking the shell and fail silently to no badge.
- The organization switcher is a searchable select in the utilities slot. Changing organization drops event context and returns to a permitted destination (existing behaviour, kept).
- The support banner uses the `AppShell` banner slot.
- The event page shows the stepper (Event information, Schedule and venue, Tickets and map, Review performance, Guests), the performance switcher, Add performance and a More menu. Deep links keep `step` and `show`.
- `OperationsLayout` keeps serving `/staff`; its organizer branch, the second sidebar and their CSS are deleted in PR12.
- Old URLs and redirects (`/organizer/concerts`, `/revenue` and so on) stay.

### Access states

One `AccessState` pattern (Callout or EmptyState) is used for every locked state:

- **Missing grant on a route:** "Needs: {{grant label}}" plus "Only a member who manages members can grant this" (the grant that gives access to members is `MEMBERS`), a link to the permitted dashboard and, when another membership has the grant, a button per eligible organization (the `PerformanceEventAccessHelp` behaviour).
- **No organization:** explains that organizer access comes from an invitation. Next steps: open the invitation link in your email, or contact TicketBox for a partner link. There is no Apply button: `/partner/apply` needs a token that an admin issues. A load error keeps "Check again" and "Log out".
- **Money without FINANCE:** money tiles, columns and exports are omitted, and a note names the grant. A zero is only shown when the value is zero.

### Ticketing APIs

- **`compare=previous`** on `GET /api/organizer/sales/summary`: same window length immediately before, same fields as the Admin response in `previous`, in the organization reporting zone. Without `FINANCE` the money fields of both periods are omitted.
- **`GET /api/organizer/sales/events/progress?eventIds=a,b,c`:** at most 100 ids, scoped to the organization (foreign ids are ignored). Each item: `eventId`, `netTickets`, `capacity` (null when unknown). Needs `EVENTS` or `FINANCE`. Tickets only, no money.
- **Organizer orders list:** `page` (0-based), `size` (default 20, max 100), `from` and `to` (dates, inclusive, in the organization reporting zone), `q` (order reference prefix). With `page` the response is the same page object as the admin list. The existing "search by" lookup (reference, buyer email, transaction id through `orders/support`) stays. Existing parameters keep working.
- **`GET /api/organizer/manage/orders/export`:** `FINANCE`, same filters as the list, CSV (UTF-8 BOM, CRLF) with the same columns as `/api/admin/orders/export`, at most 10,000 rows. When truncated the response carries `X-Export-Truncated: true`.
- Filtering by organization precedes pagination and export. No fee column anywhere.

### Catalog: duplicate event

`POST /api/organizer/manage/v2/events/{id}/duplicate` with `{title, firstStartsAt, includePerformances}` (`EVENTS`):

- Creates a new draft event in the same organization copying content, classification, translations, poster and artist biography. The poster file is copied or re-referenced so that deleting one event does not remove the other's file.
- With `includePerformances`, each performance becomes a draft with its venue space, map, stock pools and ticket types. All times and sale windows are shifted by the offset between the first source performance and `firstStartsAt`, with the existing DST handling of "duplicate performance".
- The copy has no publication, review or release state. Drafts do not reach Ticketing or Check-in before review, so there is no contract or outbox change.
- A past `firstStartsAt` is rejected; the title follows the create rules.
- Returns the new event (same shape as create) with 201.

### Check-in: add one guest

`POST /api/organizer/manage/concerts/{concertId}/guest-lists/entries` (`EVENTS`, released performance): body fields are the CSV columns of the import (phone, full name, category, sponsor, notes). The same validators and duplicate rule apply (a duplicate phone in the guest list is rejected with the same error code). It records an audit entry like an import batch of one. A static `guest-list-template.csv` ships in `frontend/public` so it needs no API.

### Identity: member status

`PUT /api/organizations/{id}/members/{accountId}/status` with `{active}` (`MEMBERS`):

- Refuses the caller's own membership and the last active member holding `MEMBERS` (409 with a stable code).
- Deactivation keeps grants and history, removes access on the next request, and is audited. Reactivation restores the grants.
- Distinct from "Remove member" (which deletes the membership) and from the Admin account lock.

### Web

- **New patterns:** `OptionCard` (selectable radio card for selling model, map starter and release choice) and `SetupChecklist` (progress card with done, current and to-do items). Both are added to `components/ui` and `/admin/design-system` before any page uses them, with a unit test for the ARIA contract.
- **Replacements:** `DateRangePopover` for report and order periods, `BarChart` (net sales bars) with `LineChart` (tickets on a secondary axis) for the trend, `ConfirmDialog` for unsaved-change, delete and remove confirmations. No `window.confirm` remains in organizer code.
- **Dashboard "Needs attention":** changes requested, refund requests waiting, drafts in preparation, and an incomplete profile (logo, legal name, tax code) from `GET /profile`. A new organization with no events sees a `SetupChecklist`. Each item loads and fails independently.
- **Events list:** `LifecycleBadge` and `SalesBadge`, "Content change in review", the reviewer reason, sold and capacity from the progress endpoint, Duplicate event.
- **Refunds page:** a summary of refunds in the period against net sales (`refunds`, FINANCE only).
- **Members:** the active switch next to Remove; "Account locked" stays for Admin locks.
- **Text:** every string through i18next (`en`, `vi`), real Vietnamese. Minimum 14 px. Colours from tokens only. Money formatted with the value's currency; no hard-coded `$`.
- **Responsive:** map editor and seat assignment show a notice under 1024 px that explains they work best on a larger screen and links to the zone and row list route. All other pages work at 390 px.

### Seed

`scripts/seed/organizer.mjs` builds on `bulk.mjs` and the existing seed conventions (no credentials in Git, isolated Compose projects). It creates organizations and members for each grant combination, plus no-membership, locked-grant and support-access cases; events in every lifecycle and sales state including changes requested and content change in review; performances with each selling model; orders in every status with refund requests; statements and reconciliation data; guest lists; invitations. It is the data source for the walkthrough.

### Out of scope

Organizer notifications inbox, non-VND ticket prices, payouts, bank details, scanner changes (`/staff`), and any fee or commission concept.

## Risks and mitigations

- **Large PRs for one event page:** split by step (PR6 to PR8) behind the same route; each PR keeps the page working.
- **Two shells during migration:** PR1 switches the shell for all organizer routes at once; pages not yet restyled render inside it through the legacy variable bridge.
- **Order search:** `q` filters the directory by reference prefix; the support lookup by buyer email or transaction id is unchanged.
- **Poster copy on duplicate:** tested for independent deletion.
- **Verification debt:** map performance, screen-reader pass and Compose walkthroughs from earlier changes stay open and are not claimed here.

## Open questions

None. The scope was approved on 2026-12-05.
