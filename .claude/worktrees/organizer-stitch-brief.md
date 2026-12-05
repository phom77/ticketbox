# TicketBox Organizer workspace: Google Stitch brief

Prepared 2026-12-05 from `origin/main` (commit a913209). Every route, field, action and state below was read from the code. Items marked **no API** have no backend today. Items marked **gap** are things the product feedback asks for that the current screen does not do.

Sources read: `CLAUDE.md`, `AGENTS.md`, `docs/product/organizer-concert-ux-feedback.md` (binding), `docs/product/organizer-workflow-audit.md`, `DESIGN.md`, `frontend/src/app/tokens.css`, `frontend/src/components/ui/*`, `frontend/src/components/layout/{OperationsLayout,AdminShell}.tsx`, `frontend/src/app/App.tsx`, `frontend/src/features/organizations/OrganizationProvider.tsx`, every page under `frontend/src/pages/organizer/`, `pages/operations/{ConcertDirectoryPage,OperationsReportsPage}.tsx`, `features/reporting/*`, `features/guest-lists/*`, the organizer API clients in `frontend/src/api/`, the English i18n catalogs (copy below is quoted from them), `docs/design/README.md`, `docs/design/stitch/`, and the organizer OpenSpec changes.

## How to use this brief

The admin redesign kept its Stitch output in `docs/design/stitch/<screen_id>/code.html` plus one `ticketbox_admin_design_system.md`, rendered to `docs/design/screens/<screen_id>.png` (1440 px, full page). The old-to-new mapping is in `docs/design/README.md`. Do the same for Organizer:

- Export each Stitch screen to `docs/design/stitch/organizer/<screen_id>/code.html` (ids are listed with each prompt in section 5), and the design system to `docs/design/stitch/organizer/ticketbox_organizer_design_system.md`.
- Render them with `node scripts/design/render-stitch.mjs` into `docs/design/screens/organizer/`.
- Add an "Organizer" mapping table to `docs/design/README.md` with the same columns as the admin one: mockup, route/page, reference, shared components, migration notes.
- Paste prompt 5.0 (design system and shell) first in every Stitch session, then one screen prompt at a time.

---

## 1. Organizer workspace overview

### 1.1 Who uses it

Everything under `/organizer` is wrapped as `ProtectedRoute(ORGANIZER, ADMIN)` → `OrganizationProvider` → `RequireOrganizationMembership` → `OperationsLayout mode="organizer"` (`App.tsx`). A user sees the workspace only when `GET /api/organizations` returns at least one membership. Each membership is `{ id, name, grants: OrganizationGrant[], support?: boolean }`.

Grants come from `frontend/src/api/organizations.ts`. Labels are the English catalog strings.

| Grant | Label in UI | What it unlocks (from routes and pages) |
|---|---|---|
| `EVENTS` | Manage events | `/organizer/events`, `/events/new`, `/events/:eventId` (wrapped in `PerformanceEventAccess`), `/events/:eventId/preview`. The dashboard's "Concert activity" panels and "Create concert" button. The Operations report view. The event sub-navigation in the sidebar. Performance check-in figures and gate staff assignment inside the event workspace. Guest-list import. Ticket counts (not money) in sales views. |
| `FINANCE` | View orders and revenue | `/organizer/orders`, `/organizer/refund-requests`, `/organizer/reconciliation` (each in `RequireOrganizationGrant grant="FINANCE"`). Reports views Reconciliation and Statements. **Money fields in every sales response**: `grossSales`, `refunds` and `netSales` are absent without FINANCE (`SalesFigures` in `api/sales.ts`). Editing statement details in Settings (MEMBERS or FINANCE). |
| `MEMBERS` | Manage members | `/organizer/members` (invite by email with grants, edit grants, remove, resend invite). Editing the profile and logo in Settings. Statement details (MEMBERS or FINANCE). |
| `ADMISSION` | Scan tickets for assigned performances | No organizer page. A member with ADMISSION can be assigned as gate staff on a performance (`GET /api/organizations/{id}/admission-staff` feeds the Gate staff picker). Scanning happens in the separate `/staff` workspace (role STAFF), which is out of scope here. |

- **Reports** (`/organizer/reports`) shows when the member has EVENTS or FINANCE. The Sales view needs either one. Operations needs EVENTS. Reconciliation and Statements need FINANCE.
- **Settings** (`/organizer/settings`) has no route guard. Each card checks `canEditProfile` / `canEditStatementDetails` from the profile API and shows a read-only notice otherwise.
- **Dashboard** (`/organizer`) is open to every member. Its sections depend on the grants.

### 1.2 Organization switching

- The workspace top bar holds a searchable select, "Active organization" (`SearchableWorkspaceSelect`, with search "Search organizations" and a no-match message). It lists every membership.
- The choice is kept in `sessionStorage` (`ticketbox.organization.<userId>`). A deep link `?organization=<id>` selects that organization, then is removed from the URL.
- Every API call sends the selected organization (`setRequestOrganization`).
- Switching while on a report route keeps the report view (sales, operations, reconciliation) when the new organization allows it. Otherwise the user goes to `/organizer`. The page content re-mounts per organization.

### 1.3 Support access (admins)

- A platform admin sees every approved organization in the switcher, each with `support: true` and **all grants** (ADR 0008, `openspec/changes/admin-support-access`). Sessions are recorded and listed on the admin organization page.
- While acting, a fixed status banner sits under the top bar: shield icon, "**Acting for {{organization}} as TicketBox support**" and a link, "Back to admin" → `/admin`. The account menu also offers "System Admin" → `/admin`.
- An admin reaches the workspace from admin pages ("Edit in organizer workspace", and "Create event" → pick an organization → the organizer wizard).
- An admin with no approved organizations sees a centred auth-style card: "No approved organizations" / "Approve an organizer application first. Then you can open its workspace as TicketBox support." / button "Go to organizations".

### 1.4 Permission, empty and locked states (exact behaviour)

| State | Where | What it shows today |
|---|---|---|
| Loading memberships | Whole workspace | Status text "Loading organization permissions…" |
| No membership | `RequireOrganizationMembership` | Centred auth card "No active organization". On a load error: the error, "Check again" (retry) and "Log out". Otherwise **only "Log out"** (**gap**: the product feedback wants the access state to name the permission and give a next action, for example "Open the invitation link from your email" or "Ask TicketBox for a partner link"; `/partner/apply` only works with a private token from an admin-generated link, so it cannot be a plain button). |
| Grant missing on a guarded route | `RequireOrganizationGrant` | Empty-state box: "The selected organization has not granted access to this section." + link "Back to organization overview". (**Gap**: it doesn't name which grant is needed. The grant labels above should be used, for example "Needs: View orders and revenue".) |
| No EVENTS on event routes | `PerformanceEventAccessHelp` | Title "Event access required". If another membership has EVENTS: "Choose an organization where you can manage events and edit seating and ticket types." plus one button per eligible organization. Otherwise: "This editor opens for organizations that grant you event management access. Ask the event owner for an invitation with that permission." + "Back to organization overview" (+ "Manage organizations" for admins). This is the best existing pattern. Reuse it for every locked state. |
| Report view not allowed | `ReportAccessNotice` | "Your organization hasn’t granted access to financial reports." (or the operations/sales variants) + "Back to dashboard". |
| Dashboard without EVENTS | `OrganizerOverviewPage` | Header with the organization name and "Ask an organization administrator for permission to manage concerts." |
| Section load error | Dashboard sections | Each section fails on its own: "Could not load…" or a forbidden variant, with "Try again". |
| Settings read-only | Settings cards | "Only members who manage members can change this. Ask a manager of your organization." / "…manage members or view orders and revenue…" |

---

## 2. Navigation

### 2.1 Current organizer navigation (`OperationsLayout.tsx`)

The layout is a dark, collapsible left sidebar (collapse state in localStorage), with a modal drawer below 1150 px. The top bar holds a menu button, the organization switcher, a language select, a theme toggle and an account menu ("System Admin" for admins, "Back to overview", "Log out").

Primary sidebar, in order. Items are hidden when the grant is missing.

1. **Dashboard** → `/organizer` (LayoutDashboard)
2. **Concert** (ListMusic, a disclosure button, EVENTS only). It opens a **second sidebar** containing:
   - **All concerts** → `/organizer/events` (CalendarDays)
   - **Create concert** → `/organizer/events/new` (Ticket)
   - When inside an event: the event title, then the step links Event information / Schedule and venue (drafts only) / Tickets and map / Review performance / Guests, then **View report**.
3. **Reports** → `/organizer/reports` (BarChart3, EVENTS or FINANCE)
4. **Orders** → `/organizer/orders` (Receipt, FINANCE)
5. **Refund requests** → `/organizer/refund-requests` (Undo2, FINANCE)
6. **Members** → `/organizer/members` (UserCog, MEMBERS)
7. **Settings** → `/organizer/settings` (Settings)

Footer: Log out. The organizer nav shows **no counts** today.

### 2.2 Proposed navigation on the new `AppShell` (same model as `AdminShell`)

`AppShell` props: `navigation` (always pills), `promote` (pills when they fit, otherwise in More, with `promoteReserve` slots held back), `more` (always in More), `utilities`, `banner`, `accountLinks`. The user can switch between a top pill bar and a 264 px sidebar (account menu → "Navigation: Top bar / Sidebar"). Below 1024 px a drawer lists `navigation`, then a "More" group.

| Slot | Item | Route | Icon (lucide) | Grant | Count badge (data that exists) |
|---|---|---|---|---|---|
| navigation | Dashboard | `/organizer` (end) | LayoutDashboard | any | none |
| navigation | Events | `/organizer/events` (+ `/new`, `/:id`) | CalendarDays | EVENTS | **Changes requested**: `totalElements` of `GET /api/organizer/manage/v2/event-directory?status=CHANGES_REQUESTED&size=1`, tone `warning` |
| navigation | Orders | `/organizer/orders` | Receipt | FINANCE | none |
| navigation | Refunds | `/organizer/refund-requests` | RotateCcw | FINANCE | **Waiting**: `totalElements` of `GET /api/organizer/manage/refund-requests?status=REQUESTED&size=1`, tone `info` |
| navigation | Reports | `/organizer/reports` | BarChart3 | EVENTS or FINANCE | none |
| promote | Members | `/organizer/members` | Users | MEMBERS | Pending invitations: length of `GET /api/organizations/{id}/invitations/email`, tone `neutral` (optional) |
| more | Settings | `/organizer/settings` | Settings | any | none |

- **Utilities** (right of the pills): the **organization switcher** pill (searchable select, building icon, organization name, chevron), then a settings icon button. The account chip menu holds theme, "Navigation: Top bar / Sidebar", language, "System Admin" (admins) and Log out.
- **Banner**: the support banner (`AppShell banner` prop).
- **Event sub-navigation**: drop the second sidebar. Inside an event, the event workspace page itself shows a `Stepper` (steps) and a performance switcher (section 3.4). This keeps the top bar flat, like Admin.
- **Brand label**: "TicketBox · Organizer" (Admin uses `ui:shell_adminLabel`).
- **No counts without data**: on sale, drafts and statements-ready are not good counts. `/sales/on-sale` is a list, and `/statements/eligible` pages with `hasMore` and no total. Show those on the dashboard, not in nav.

---

## 3. Complete screen inventory

Conventions: **Grant** = route guard. **Data** = API type fields the page reads. Copy in quotes is the real English string. "FB" = rules from the product feedback document that apply.

### 3.1 Dashboard: `/organizer` (`OrganizerOverviewPage` + `features/reporting/OverviewSales`)

- **Purpose**: what needs attention, how sales are going, the next action.
- **Header**: organization name. Description "Updated {{time}} (ICT)". Primary action "Create concert" → `/organizer/events/new` (EVENTS only).
- **Concert activity** (EVENTS):
  - "In preparation": up to 3 drafts from `event-directory?status=PREPARING&size=3`. Each row shows the title and "Continue setup" (legacy drafts: "Read-only concert. Changes go through TicketBox support."). The panel title links to `/organizer/events?status=PREPARING`. Empty: "No concerts in preparation."
  - "Changes requested": up to 3 from `status=CHANGES_REQUESTED`. Each row shows the title and the reviewer `changeReason`, and links to that event's review step. Empty: "No concerts require changes."
- **Sales** (EVENTS or FINANCE; each card loads and fails on its own):
  - "Tickets sold": Today and Last 7 days from `GET /api/organizer/sales/summary`. Shows `netTickets` "{{n}} tickets". With FINANCE it also shows "{{amount}} net" (`netSales`) and "{{amount}} gross" (`grossSales`), plus a currency note when the display currency is USD. Link "Open sales report".
  - "On sale now": `GET /sales/on-sale` → `SalesPerformanceStatus[] {performanceId, eventId, title, startsAt, netTickets, capacity?, sellThrough?}`. Each row shows the title (link to the sales report), "{{percent}} sold to date ({{sold}} of {{capacity}})" and a progress bar. Empty: "No performances are on sale right now."
  - "Next seven days": `GET /sales/upcoming?days=7`, plus check-in per performance from `GET …/concerts/{id}/checkin-summary`. Each row shows the title, the start time and "{{checked}} of {{total}} checked in" (or "Check-in progress is unavailable."). Empty: "No performances in this period."
- **Organization tools**: link buttons "View financial reports", "Orders and tickets" (FINANCE) and "Members" (MEMBERS).
- **States**: per-section loading "Loading…", error + "Try again", and 403 "forbidden". Without EVENTS: header + "Ask an organization administrator for permission to manage concerts."
- **FB**: "Design pages for lookup and work", "explain access states".
- **Gaps / proposals**:
  - **No setup checklist** for a new organization (audit item). It can be built from existing data: profile completeness (logo, contacts, legal name/tax code from `GET /api/organizations/{id}/profile`), whether any event exists, and members count. There is no dedicated API.
  - **No refund-request count** on the dashboard (it exists via the refund list `totalElements`).
  - **No KPI deltas**: organizer `SalesSummary.previous` is admin-only (`compare=previous` exists only on `/api/admin/sales/summary`). Don't show "+12% vs last period" on organizer KPIs (**no API**).
  - Sell-through per performance exists, but there is no event-level rollup on the dashboard.

### 3.2 Events directory: `/organizer/events` (`ConcertDirectoryPage`, EVENTS)

- **Header**: "Your events" + primary "Create concert".
- **Filters**:
  - Search form "Search concerts" (max 160 characters) + "Apply".
  - Status select: "All statuses", Draft, In review, Changes requested, Scheduled, On sale, Sold out, Past, Cancelled (+ "In preparation" when arriving from the dashboard link). Query params: `q`, `status`, `page`.
- **Data**: `GET /api/organizer/manage/v2/event-directory` → `OperationsEventRow {id, title, description, category, legacyConcertId, performanceCount, preparing, changesRequested, nextStartsAt, actionPerformanceId, changeReason, posterUrl, status, contentChangeInReview, lifecycle (DRAFT|IN_REVIEW|SCHEDULED|LIVE|ENDED|CANCELLED), sales (NOT_ON_SALE|ON_SALE|SOLD_OUT|SALES_CLOSED)}`, paged.
- **Table columns**:
  - "Concert": poster thumbnail, title, "{{count}} performances".
  - "Next show": date and time, or "—".
  - "Status": a single bold text, plus the reviewer reason when changes are requested, plus a "Content change in review" badge.
  - "Actions": Open (primary; links to the action performance and the review step when changes are requested), Preview, Report.
- **Pagination**: "{{total}} results", Previous / Next.
- **States**: "Loading event information". Error + "Refresh". First-run empty: "No concerts yet" / "Create a concert to start planning its schedule and tickets." Filtered empty + "Clear filters".
- **Gaps**:
  - The API already returns `lifecycle` and `sales`, but the page shows one text status. Use the two badges (`LifecycleBadge` + `SalesBadge`) as on Admin.
  - **No sold/capacity bar per event** in this API (**no API**; per-performance sell-through exists only in `/sales/on-sale`).
  - **No "Duplicate event"** (**no API**; only duplicate performance).
  - The filters are a native form, not `FilterBar` with chips.

### 3.3 Create event: `/organizer/events/new` (`NewPerformanceEventPage`, EVENTS)

- Back link "Your events". H1 "Create concert".
- The steps row shows only "Event information" as active.
- Body: the Event information form (3.4.1) in its create mode. Saving creates the event (`POST /events`) and navigates to `/organizer/events/:id`, which opens the Schedule step.
- Leaving with unsaved changes asks "Leave this step and discard unsaved changes?" (native `window.confirm`; **gap**: use `ConfirmDialog`).

### 3.4 Event workspace: `/organizer/events/:eventId` (`PerformanceEventPage` → `EventWorkspace`, EVENTS)

- Query params: `step` (event | schedule | tickets | review | guests) and `show` (performance id).
- **Data**: `GET /api/organizer/manage/v2/events/{id}` → `ManagedEvent` (event details + `draftVersion`, `contentVersion`, `performances: ManagedPerformance[]`). `ManagedPerformance` adds `saleStartAt|null, draftVersion, venueSpaceId, venueAddress, spaceName, doorsOpenAt, maxPerAccount, publicVisible` to the buyer `Performance` (status, startsAt, endsAt, timezone, saleEndAt, venueName, salesSuspended…). `GET /venues` → `Venue {id, name, address, city, timezone, capacityHint, version, spaces[{id,name}]}`.
- **Header**:
  - Back link ("Your events", or "Reports" when opened from a report).
  - H1 = event title, with a "Draft" pill until any performance is released.
  - Actions: "Preview" (→ `/preview?performance=`), and "Delete event" (only when every performance is a draft).
- **Performance context bar** (once any performance exists):
  - Searchable select "Current performance", one option per performance: "{{time}} · {{venue}} · {{status}}". Status labels: Draft, Sale scheduled, On sale, Sales paused, Sold out, Sale ended, Cancelled, Completed.
  - "Add performance".
  - Overflow menu "More": Add dates, Duplicate, Apply pricing to other dates (when other draft dates exist), Manage venues, Delete draft performance (destructive, drafts only).
- **Steps row** ("Concert preparation steps"): 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests.
  - Completed steps show a check.
  - Schedule is open only for a new or draft performance. Tickets and Guests need a performance. The Review link is clickable only for released performances; a draft reaches Review through "Save and review" in Tickets.
- **Under the steps on non-draft performances**: the **Sales controls** panel (3.4.10).
- **Delete confirms**:
  - Event: "This permanently deletes "{{title}}", all of its draft performances, its poster and artist biography files. This cannot be undone."
  - Draft performance: "This permanently deletes the draft performance {{when}} of "{{title}}" with its map and tickets. Shared venue templates are kept. This cannot be undone."
- **Toasts**: "{{count}} dates added as drafts.", "Draft copy created.", "Pricing applied to {{count}} dates.", ""{{title}}" was deleted.", "Draft performance deleted.", and sale-window sync messages.
- **States**: "Loading event information", error + "Refresh", unsaved-change guard on every navigation.
- **Legacy concert** (a performance with `legacyConcertId`): header with a "Read only" pill and a **Concert summary** card instead of the steps. It shows Status, Starts, Venue, Ticket sales; Preview / Report / Orders links; a Ticket types table (Ticket, Price, Available); "Request a change" ("To change "{{title}}", ask TicketBox support…") and Guests.

#### 3.4.1 Step 1, Event information (`EventDetailsStep`, `EventPosterField`, `EventBioGenerator`, `ClassificationPicker`, `ConcertTextFields`)

- **Basics**: "Title" (required: "Enter a concert title."). **Classification** (combobox pattern with search):
  - "Category": Concerts, Festivals, Sports, Arts, Theater & Comedy, Family, Other.
  - "Main genre", filtered by category. For example V-Pop, Indie, Rap & Hip-Hop, EDM & Electronic, Rock, Bolero & Trữ tình, Ballad, Jazz, Classical & Orchestra, K-Pop, Acoustic, Vietnamese Traditional; Theater, Stand-up comedy, Musical, Cải lương, Chèo & Tuồng, Water puppetry; Football, Esports, Running & Marathon…
  - "Additional genres": up to 3 removable tag chips.
  - Hint: "A category and a main genre are needed before a performance can be submitted for release."
- **Description and translations**: "Description (optional)", plus a translation fieldset per language (title + description) for English and Vietnamese.
- **Poster**: "Card (3:4)" and "Banner (16:9)" previews; "Position the poster" with a draggable focal point ("Drag the dot to the main subject. Arrow keys also move it.", "Focus at {{x}}% across, {{y}}% down", "Reset to centre"); "Remove poster". Rules: JPEG/PNG/WebP, source up to 40 MB, uploaded up to 5 MB.
- **Artist biography**: a textarea (20,000 characters), plus an inline **Draft the biography from a PDF** card:
  - "Choose PDF" / "Artist PDF". Note: "Scanned PDFs without text cannot be read."
  - Progress: "Creating the draft. This usually takes under a minute."
  - When done: "The draft biography is in the field above. Review it, then save." If a biography exists: "Replace with generated draft" / "Keep current biography".
  - Requires a saved event.
- **Buyer information**: "Age rating" (Not set, ALL, 13+, 16+, 18+) and "Refund policy" (2,000 characters, with a counter).
- **Released event**: content edits go through review.
  - A "Live" status with help text: "Buyers see this version. Changes you make are reviewed by TicketBox before buyers see them."
  - Side-by-side "Live version" / "Proposed version".
  - Actions: Edit → "Changes saved as a draft. Submit them for review when they are ready." Then "Submit for review", "Withdraw", "Discard changes" (confirm), "Preview proposed version". "Reviewer note: {{reason}}" when changes are requested.
  - A new poster is staged ("A new poster is part of your pending changes and is shown to buyers only after approval.").
- **Classify prompt** on events without classification: "Classify this event" / "This event has no category or main genre yet, so buyers cannot find it by genre."
- **FB**: guided steps with saved progress and specific validation. ✓ mostly. Gap: unsaved-change prompts use native confirm.

#### 3.4.2 Step 2, Schedule and venue (`PerformanceScheduleForm`, `DateTimePicker`)

- **Venue**: searchable "Venue / space" select ("Choose a venue space"), "Use the current venue again", "Add venue" inline form (Venue name, Address, Space name; "Enter the venue name, address, and space name.").
- **Time zone**: "Time zone: {{zone}}" + "Change time zone" (searchable IANA list "Venue time zone").
- **Performance and doors**: "Show starts", "Show ends" (+ shortcut "Show ends 2 hours later"), "Doors open (optional)" (+ "Doors open 30 minutes before"). Every field is the accessible **calendar + time picker** showing the zone and GMT offset next to the value.
- **Sale schedule and limits**: "Sale opens at" (+ "Start sales when published"), "Sale closes at" (+ "Close sales when the show starts"), "Ticket limit per account", checkbox "Show on the public event page after publication".
- **Validation**:
  - "Choose a date and time."
  - "End time must be after the start time."
  - "Doors must open by the show start time."
  - "Ticket sales must close after they open."
  - "Ticket sales must close by the show start time."
  - DST: "This local time is skipped when clocks change…" / "…occurs twice…"
  - Summary: "Check the highlighted times before continuing."
  - Shortcuts need a start first: "Choose the show start first to use these shortcuts."
- Help: "If you change the sale window, check the sale dates of your ticket types before publishing."
- **FB**: calendar-based date/time with venue timezone ✓ (implemented). No raw timestamps ✓.

#### 3.4.3 Scheduling dialogs (`pages/organizer/scheduling/*`)

- **Add several dates**: "Choose several days and one start time. Each day becomes a draft performance that needs its own review."
  - Fields: "Days" (always-visible multi-date calendar with removable chosen-day chips), "Start time" (e.g. 19:30), "Times are in {{zone}}.", "Copy setup from" (a performance, or "Do not copy (schedule only)"), "Venue space", "Duration (minutes)", "Doors open (minutes before start)".
  - Errors: "Choose at least one day.", "Enter a valid time, for example 19:30.", DST skipped days.
  - Submit: "Add {{count}} dates". API `POST /events/{id}/performances/bulk`.
- **Duplicate performance**: "Creates a draft copy with the same venue space, map, stock pools and ticket types. Times and sale windows move by the same offset." Field "Start of the copy" (calendar picker). Error "Choose a start in the future." Submit "Create draft copy".
- **Apply pricing to other dates**: "Copy the ticket types and prices of {{when}} to other draft dates of this event." A checklist "Draft dates to receive the pricing". Warning: "Ticket types of the chosen dates are replaced… Only dates with identical stock pools qualify." Empty: "There are no other draft dates with the same stock pools." Submit "Apply pricing".
- **Venues** (library): "Edit your venues, add spaces and set the default time zone for new performances."
  - Per venue: Venue name, Address (locked note: "Name and address stay fixed while a released or in-review performance uses this venue…"), City, Default time zone, "Capacity hint (optional)" ("Shown in the map editor as a reminder…"), "Save venue".
  - Spaces list: Rename, "New space name" + "Add space".
  - "Add a new venue" (Venue name, Address, First space, "Create venue").

#### 3.4.4 Step 3a, ticket setup choice (`PerformanceTicketSetup`)

- "How will buyers choose tickets?" offers four option cards:
  - **General admission**: "Buyers choose a ticket and quantity. Set a capacity for the room."
  - **Admission by zone**: "Buyers choose a standing or unnumbered area, such as Floor or VIP."
  - **Reserved seats**: "Buyers choose a numbered seat. Set the price by row, section or individual seat."
  - **Zones and reserved seats**: "Buyers can choose a standing zone or a numbered seat on the same map."
- A "Change ticket setup" action returns here.
- **FB**: supports GA, standing zones, unnumbered reserved zones, numbered seats and mixed ✓.

#### 3.4.5 Step 3, Tickets and map overview (`PerformanceWorkspace` stage `tickets`)

- A two-task panel:
  - **Seating map**: status "{{count}} sections saved" / "Unsaved changes" / "Add at least one way for buyers to choose a place".
  - **Tickets and pricing**: "{{count}} active ticket types" / "{{count}} seats need a ticket type" / "Add ticket prices and quantities".
- **Ticket summary card**: Selling model, Total capacity, Ticket types, Prices; "Edit seating map" / "Add seating map".
- Buttons: "Continue to tickets", "Back to ticket setup", "Save sale", "Save and review"; after release, "Publish sale revision".
- **Messages**:
  - "Save the layout before editing ticket assignments or publishing."
  - "Publishing locks the layout and seat assignments. Open a draft performance to edit them."
  - "The configured capacity ({{configured}}) is above the venue capacity hint ({{hint}}). You can still save."
  - "The saved map is incomplete for this ticket setup…"

#### 3.4.6 Map starter (`PerformanceLayoutStarter`)

- "Start your map": "Choose a starting point. Everything stays editable, and nothing is saved until you save the layout."
- "Saved templates for this venue space" (template cards).
- "Starter layouts":
  - **Standing floor + seated stands**: "A stage, a standing floor and two seated side stands."
  - **Numbered theatre**: "A stage and one seating section with lettered rows and numbered seats."
  - **Arena**: "A stage, a standing floor and up to four seated stands around it."
- Each starter has size inputs: Standing floor capacity, Rows per stand, Seats per row, Number of stands (1 to 4), "Leave a center aisle". A live total reads "{{seats}} seats and {{standing}} standing places". Button "Use this layout".
- Also "General admission without a map" and "Blank canvas".
- Note: "Starter layouts are generic shapes. For an exact venue, save a template or draw over a background image."

#### 3.4.7 Seat map editor (`PerformanceLayoutEditor` + `PerformanceMapCanvas`)

- Heading "Venue layout", totals "{{areas}} sections · {{seats}} seats".
- **Toolbar** ("Map tools"):
  - Select and move; Pan map ("or hold Space and drag").
  - **Add to the map**: Standing zone, Seated section, Stage, Walkway; outline type Rectangle / Polygon / Arc. Placement help: "Drag on the map, or add it in a free space." / "Click each corner, then finish the outline." / "Drag outwards from the centre of the curve, then adjust the handles."
  - **Edit selection**: Duplicate, Rotate 15° left/right, Select all, Align and distribute.
  - History: Undo, Redo. View: Snap to grid, Zoom in/out, Fit map, Full screen.
- **Canvas**: SVG; "Zoom in or choose a zone to edit seats." Finish outline / Cancel drawing.
- **Properties panel** (selected object):
  - Display name, Type, capacity for standing zones.
  - **Seats generator**: Number of rows, Seats per row, First seat number, "Leave a center aisle", "Generate {{count}} seats"; "Draw a custom row".
  - Row options: Seat count, "Bend the row". Arc: inner/outer radius, start angle, sweep.
  - Transform: "Rotate by (°)", "Smooth outline".
  - Seat: "Accessible seat", "Restricted view", "Block this seat".
- **Zones list** (the accessible list route): each section shows "Standing zone" or "Seated section" with "{{count}} seats"; "Map objects", "Select a map object".
- **Import or reuse a map**:
  - "Import interactive SVG" (sample download, format help).
  - "Floor plan image" (PNG/JPEG background to trace).
  - "Import seats from CSV" (section,row,seat,x,y; sample download).
  - "Venue template" (choose / "Copy template to draft" / "Save as a venue template").
- **Limits and errors**: 500 objects per type, 100,000 seats, "This section overlaps another…", "Draw a closed outline without crossing its edges.", "This row already has a seat with that number."
- **FB**: templates ✓, generated rows and seats ✓, direct canvas editing ✓, properties panel ✓, undo ✓, zoom ✓, image/SVG import ✓, list route ✓. Open item: large-map measurement and screen-reader pass (`seating-and-ticket-authoring-polish` tasks 6.1 to 6.4 open).

#### 3.4.8 Tickets and stock (`PerformanceSaleEditor`, tab "Ticket types")

- "Tickets and stock" + an info toggle, "How stock pools work": "A pool is the number of places you can sell. Ticket types in the same pool share those places: with 500 places, Early bird and Standard together sell at most 500."
- Add buttons: "Add standing area", "Add general admission", "Add seated ticket type".
- **Pool card**:
  - Name; kind "Reserved seats" / "Standing area"; "Section" select; "Capacity".
  - Counts "{{n}} places" / "{{n}} seats" and "{{n}} ticket types". "Remove stock pool".
  - Help: "These ticket types share the pool. Together they cannot sell more than its capacity."
- **Ticket type row**: Name, price (₫), "On sale" toggle, "Own sale window" badge, "Min {{n}}", Edit / "Add an early bird" / Remove.
- **Ticket type form**:
  - "Ticket type name", "Price in VND" (money input; "Enter a price above 0 ₫").
  - "Minimum per order" ("Use 2 for pair tickets…").
  - "Description for buyers (optional)" (500 characters; placeholder "What is included, for example a poster and fast-lane entry").
  - Advanced: "Sell from stock pool"; "Use its own sale window" with presets "Whole sale period / Early bird (until a date) / Final days before sales close / Starts later / Custom".
- Locked after release: "Stock pools are fixed once sales open. You can still change names, prices, descriptions and sale windows."
- Empty: "No tickets yet. Add your first ticket type to start selling."
- Data: `SaleDraft {version, groups: SaleGroup[{id, sectionId, sectionLabel, kind, capacity, seats[]}], offers: SaleOffer[{id, groupId, name, price, currency:'VND', saleStartAt, saleEndAt, active, description?, minPerOrder?}]}`.
- **Multi-currency**: offers are **VND only** in the API (`currency: 'VND'`). Pricing in other currencies has **no API**.

#### 3.4.9 Assign seats (`PerformanceSeatAssignments`, tab "Assign seats")

- "Assign seats to" (ticket type picker). Help: "Pick a ticket type, then click seats to assign them…"
- Seat map with seats coloured by ticket type, plus a legend "Seat counts by ticket type" and "{{n}} unassigned seats".
- Bulk actions: "Assign remaining seats in section", "Assign unassigned seats in row {{row}}", "Change the price for the whole section / all of row {{row}}" (confirm "Use the selected price for {{count}} seats?…").
- An accessible row list ("Row {{row}}", "Row {{row}}, seat {{seat}}", "Show more rows").
- Toast: "Applied {{name}} to {{count}} seats. Save tickets to keep the changes."
- Empty: "Add a seated ticket type first, then assign its seats here." + "Go to ticket types".
- **FB**: select a seat or zone and assign the ticket type and price ✓.

#### 3.4.10 Step 4, Review performance and release (`ReviewPerformance` in `PerformanceWorkspace`)

- **Summary groups**:
  - Show: Title, How buyers choose tickets, Venue space, Show times, Doors open at, Venue time zone.
  - Sales: Sales window, Ticket limit per account, Public listing.
  - Mapped sections, Total sellable inventory (or "General admission without a map"), Active ticket types (name, price, window; "No ticket types are active.").
- **Blocking issues** list: "Complete these items before publishing.", each with "Fix in Event information / Fix in Schedule / Fix in Tickets". Also "Save ticket and map changes before publishing." and the classification issue.
- **Release choice** ("When should this performance go public?"):
  - "Release as soon as approved" ("It becomes public automatically after approval, as long as sales have not started yet.").
  - "Release at a scheduled time" with "Public release time" (calendar picker in the venue zone, shortcuts "In 15 minutes" / "When sales open"; errors for past or after sale start).
- Submit: "Submit for review" → toast "Publication submitted."
- **After submit**: the "Publication status" card. Release state badge: Awaiting review, Scheduled, Waiting for Ticketing, Public, On hold, Schedule expired, Rejected, Changes requested. Also Ticketing and Check-in sync, a reviewer reason, and "Open public event".
- Data: `Publication {status, saleVersion, ticketingAcknowledged, checkinAcknowledged, review: PerformanceReview{publishAt, releaseOnApproval, state, reason, summary{…offers[]}}}`.

#### 3.4.11 Live performance panels (released performances; same page, under the steps)

- **Sales controls** (`PerformanceSalesPanel`; `GET /performances/{id}/sales` → `SalesState {status, salesSuspended, pause{state, reason, pausedAt}, request{kind, reason, proposedStartsAt, proposedEndsAt, state, decisionReason}, disruption}`):
  - Buttons: "Pause sales" / "Resume sales", "Request cancellation or postponement", "Withdraw request".
  - Lines: "Pause reason: {{reason}}", "Proposed start: {{when}}", "Decision: {{reason}}".
  - Locked: "Sales controls close when doors open. Contact TicketBox for help with this performance."
  - **Pause dialog**: "Buyers cannot start new purchases while sales are paused. Platform operators see your reason…" + Reason → "Pause sales". **Resume dialog**: "Buyers can purchase again once TicketBox applies the change."
  - **Request dialog**: "What do you need?" (Cancel / Postpone), Reason, Proposed start / Proposed end (calendar pickers), "Also pause sales now". Notes: "TicketBox operations review your request. Nothing is cancelled or moved until an operator confirms it." / "This sends a request only. You will see the decision here." Submit "Send request".
- **Check-in** (`PerformanceCheckinPanel`, once Check-in acknowledged; `CheckinSummary` + `GET /performances/{id}/checkins`):
  - "{{checked}} of {{total}} valid tickets admitted" with a progress bar.
  - Online and Offline admissions; "Guests checked in" {{checked}} of {{total}} ("Guests are counted separately from ticket progress.").
  - "Admissions per gate" (gate, count). "Recent admissions" (10 newest: Time, Gate, Ticket ref, Type, Staff).
  - "Updated {{time}}" or a stale warning "Not current. Last updated {{time}}." "Times are shown in the venue time zone ({{timezone}})." Refresh.
- **Gate staff** (`PerformanceStaffPanel`): assigned list (staff name, granted at, "Revoke access"); "Search by name or email" picker over members with ADMISSION; "Assign staff". Empty: "No other gate staff are available to assign."

#### 3.4.12 Step 5, Guests (`PerformanceGuests`)

- **Before release**: locked card "Guest import opens after release" / "Guest lists belong to a released performance…" + "Go to the release step".
- **After release**:
  - "Upload a new list": choose CSV (max 10 MB), "Add to queue" (scheduled import).
  - "Latest progress / Processing status": batch snapshot (status Pending / Running / Successful / Partial / Failed / Skipped; rows total / success / error).
  - "Processing history" table (filters: status, source "Manual upload / Scheduled").
  - Batch detail dialog lists the guests: phone, full name, category, sponsor, notes, checked-in time and gate.
- **Gaps** (audit asked for these): **no downloadable CSV template**, **no manual "add one guest"** (**no API**; import only), and no guest search on this screen (an API exists: `GET …/guest-lists?query=`).

### 3.5 Event preview: `/organizer/events/:eventId/preview` (EVENTS)

The buyer `EventDetailPage` in preview mode (`GET /events/{id}/preview[?revision=true]`), including draft performances. It is a buyer surface: don't mock it in the organizer set. Only the top "Preview" ribbon/back link is organizer UI.

### 3.6 Reports: `/organizer/reports` (`OperationsReportsPage scope="organizer"`)

- Header "Reports"; "Back to concert" when `returnTo` is set; "Orders" link (FINANCE).
- View links (tabs): **Sales** (EVENTS or FINANCE), **Operations** (EVENTS), **Reconciliation** (FINANCE), **Statements** (FINANCE). The default is Sales. `?view=revenue` maps to sales. `/organizer/revenue` redirects here. (`OrganizerRevenuePage.tsx` is unrouted dead code.)

#### 3.6.1 Sales (`features/reporting/SalesReport`)

- **Filters** ("Sales filters"): "Event" searchable ("All events", "Search events"; `GET /sales/events`), "Performance" ("All performances").
- **Period**: preset buttons Today / Last 7 days / Last 30 days / This month / Custom. Custom shows **native date inputs** From / To + Apply (max 1,096 days). (**Gap**: use `DateRangePopover` as on Admin.)
- Actions: "Export CSV", "Export PDF" (`GET /sales/export`, optional currency USD).
- Caption "{{from}} – {{to}} · {{zone}}" with an info popover: "Sales count on the payment date and refunds on the refund date, in the {{zone}} timezone." + "Timezone settings" link. A "Provisional: some performances haven’t ended yet, so these figures can still change." note.
- **Sales summary**: Net sales, Gross sales, Refunds (FINANCE only); Net tickets, Tickets sold, Refunded tickets, Orders, "Sell-through (to date)" ("{{capacity}} sellable tickets, counted to date").
- **Trend**: "Group by" Hour / Day / Week (`GET /sales/trend` → buckets with the same figures). Currently drawn by `features/reporting/TrendChart` (hand-built SVG). **Gap**: move to `BarChart` (combo: net sales bars + tickets line on a secondary axis).
- **Breakdowns**:
  - "By performance": Performance, Sold, Refunded, Net, Orders, Sell-through (to date), Gross, Refunds, Net sales, "Provisional" flag; paged "{{from}}–{{to}} of {{total}}".
  - "By ticket type": the same columns with Ticket type.
- Empty "No sales in this period."; loading "Loading sales figures…"; export error.
- **Display currency**: the organization setting VND or USD converts using the platform rate (`GET /api/organizer/exchange-rate/usd`); a currency note says amounts are approximate. Stored amounts stay VND.
- **No platform fee or commission anywhere.** There is no fee concept (decision).

#### 3.6.2 Operations

- Filter panel "Operational report":
  - From / To (**native `datetime-local` inputs**: **gap**, use the date-range popover).
  - Status (On sale now, Upcoming, Draft, On sale, Sold out, Cancelled, Completed).
  - Concert picker (searchable). "Apply filters".
  - Note on period semantics.
- Results table:
  - Concert; Performance ("Open performance" + venue · space); Performance time.
  - Status (+ "Sales suspended"); Publication (Submitted, Scheduled, Changes requested, Rejected, Held, Released, Missed, Published, On sale).
  - Ticket sync and Check-in sync ("Synced", "Awaiting sync", "No data").
- Paged. Data: `OperationsPerformanceRow`.

#### 3.6.3 Reconciliation (`ReconciliationPage`, also standalone at `/organizer/reconciliation`)

- "Payment reconciliation". Filters: From date, Before date, "Date basis" (Payment initiated / Collection verified), Concert, Apply. "Download CSV".
- **Totals**: Transactions, Paid order sales, Verified collections, Awaiting sync, Latest snapshot received.
- **Table**: Order / transaction (ref, transaction id or "No transaction reference"), Concert, Payment status (Created, Processing, Awaiting buyer, Paid, Expired, Cancelled, Failed, Needs review, Late payment requires reconciliation…), Initiated, Verified, Collected, Recorded refund, Snapshot received.
- Paged. Data: `ReconciliationReport`.

#### 3.6.4 Statements (`features/reporting/StatementsView`)

- "Ready for a statement" (searchable): "Ended events and performances. A statement fixes their sales and refunds when issued."
  - Columns: Performance or event ("Event, {{n}} performances" / "Performance"), Ended, Net sales to date, Statement ("Not issued", number, "Out of date", "Details changed"), Actions (Issue / Re-issue).
- "Issued statements" with an Event filter.
  - Columns: Number, Issued, Net sales, Status ("Revision {{n}}", "Superseded by {{number}}", "Up to date", "Out of date: sales or refunds changed after issue", "Details changed since issue"), download PDF / CSV.
  - Note "{{n}} orders not yet reconciled." + "Open reconciliation".
- Footnote: "Statements record net sales. They are not invoices or payouts."
- **Issue confirm dialog**: "The statement is numbered and cannot be changed…". Preview "Details printed on the statement": Legal name, Tax code, Billing address ("Not provided"), a warning when missing + "Open settings".
- Data: `EligibleScope`, `Statement {number, revision, status, totals{grossSales, refunds, netSales, saleOrders, refundOrders, ticketsSold, ticketsRefunded, verifiedCollected, verifiedRefunded, unreconciledOrders}, lines[]}`.
- **Payouts**: **no API** (decision: no payout ledger, bank accounts or money movement).

### 3.7 Orders: `/organizer/orders` (`AdminOrdersPage apiScope="organizer"` → `OrderDirectory`, FINANCE)

- Header "Orders and tickets".
- **Lookup bar**: "Search by" (Order reference / Buyer email / Transaction ID) + input + "Search" / "Clear search".
- **Filters**: `EventPerformancePicker` (event then performance), "Order status" (All, Awaiting payment, Paid, Expired, Cancelled, Payment failed, Refunded), "Refresh".
- **Inline stats** (computed in the browser over the loaded list): Total orders, Paid, Revenue. Replace with `StatTile`s. Note that they are not period figures.
- **Table**: Order (ref), Event, Status badge, Total, Created, Actions "Details". Paged in lookup mode ("{{orders}} orders · Page {{page}} of {{total}}").
- **Order detail** (side dialog `OrderDetailPanel`):
  - Title = event title. Facts: Reference, Status, Total, Created, Payment due.
  - Items table: Ticket type, Qty, Unit price, Subtotal.
  - Support sections: tickets (ref, status, issued), payment attempt (state, provider, amount, transaction, verified) and refund cases, email delivery.
- States: "Loading…", "Could not load orders.", "No matching orders", "No orders", "You no longer have access to this order."
- **Gaps**: **no order or attendee CSV export for organizers** (**no API**; `/api/admin/orders/export` is admin-only), no date-range filter in organizer scope (the `from/to` filters are admin-only).

### 3.8 Refund requests: `/organizer/refund-requests` (`RefundRequestsPage`, FINANCE)

- Title "Refund requests". Intro: "Approve to send a request to our team for the refund, or decline with a note the buyer will see. Buyers can request a refund until 24 hours before doors open."
- Status filter "Filter requests" (REQUESTED, APPROVED, REJECTED, WITHDRAWN, REFUNDED, FAILED).
- **Table**: "Event and order" (event title, order ref, amount in the request currency), Reason, Requested (date), Status (+ origin BUYER/POSTPONEMENT, decision note), Actions:
  - "Approve" / "Decline" (inline form "Note for the buyer (required)" + "Send decline" / "Cancel").
  - "Retry hand-off" when `awaitingCase` ("The refund case is not open yet. Retry the hand-off.").
- Toasts: "Request approved. Our team will confirm the refund." / "Request declined. The buyer was notified."
- Paged "Page {{page}} of {{total}}". Denied: "You need the finance permission to manage refund requests."
- Data: `ManagedRefundRequest {id, orderId, orderReference, concertId, concertTitle, amount, currency?, status, origin, reason, decisionNote, createdAt, decidedAt, awaitingCase}`.
- **Gap**: the audit asks to "show the refund's effect on net revenue". That is not shown (the data exists in the sales summary `refunds`).

### 3.9 Members: `/organizer/members` (`OrganizationMembersPage`, MEMBERS)

- Header "Members" ("{{count}} members") + primary "Invite member".
- "Member directory": "Search members", "Refresh member list".
- **Rows**: full name, email, role, permission chips, active / "Account locked". Selecting a member opens an editor panel ("Edit permissions for {{member}}") with grant checkboxes (Manage events / View orders and revenue / Manage members / Scan tickets for assigned performances), "Save permissions", "Remove member" (confirm "This member will lose access to this organization…").
- **Invite dialog**: "Work emails, one per line" (max 50: "Enter up to 50 work emails."), grant checkboxes, "Create invitation". Per-email outcome: INVALID, UNAVAILABLE, MEMBER, PENDING, QUEUED.
- **Pending invitations** list: email, expires, delivered, "Resend link".
- Empty: "This organization has no members yet." / "No members match your search."
- Data: `OrganizationMember {accountId, grants, active, email, fullName, role}`, `PendingOrganizerInvite {id, email, expiresAt, delivered}`.
- **Gaps**: leftover "Recipient account ID" strings exist in the catalog (audit: remove). **Deactivate** (as opposed to remove) exists only for admins (`/api/admin/.../status`): **no organizer API**.

### 3.10 Organization settings: `/organizer/settings` (`OrganizationSettingsPage`)

Title "Organization settings". A section index ("Settings sections": Profile, Statement details, Reporting) and an "Unsaved changes" marker per card.

- **Profile** (needs `canEditProfile`, i.e. MEMBERS):
  - "Display name" (read-only: "The name was approved by TicketBox and appears on buyer pages. To change it, contact TicketBox." + "Contact TicketBox").
  - Contact email, Contact phone, Website ("Start with https://"). "Save profile".
  - **Logo**: JPEG/PNG/WebP, ≤2 MB, ≥128×128, "Shown on statements", "Remove logo".
- **Statement details** (MEMBERS or FINANCE): "Printed on settlement statements. If they are empty, statements show the display name." Legal name, Tax code ("10 digits, or 10 digits, a hyphen and 3 digits."), Billing address. "Save statement details".
- **Reporting**:
  - Timezone picker ("Reports group sales by day in this timezone. A single performance uses its venue timezone.").
  - "Display currency" VND (₫) / USD ($) ("Reports show amounts in this currency. Stored amounts stay in VND.").
  - "Save reporting settings".
- Toasts: "Settings saved", "Logo saved", "Logo removed". Optimistic version conflicts reload.
- Data: `OrganizationProfile`.
- **Gaps**: personal display preferences (theme, nav layout) live in the account menu (`DisplayPreferences`) and could also be shown here as on Admin. Bank/payout details: **no API** (decision).

### 3.11 Redirects (no screen)

`/organizer/concerts`, `/ticket-types`, `/guests`, `/artist-bio` → `/organizer/events`. `/concerts/:id[/preview]` → `/organizer/events/:eventId[/preview]`. `/revenue` → `/reports?view=sales`.

### 3.12 Not built (do not mock as real features)

| Feature | Status |
|---|---|
| Organizer notifications inbox | **no API** (admin and buyer notifications only) |
| Payouts, bank accounts, balances | **no API**, by product decision (statements only) |
| Platform fee / commission / net payout after fee | Not a concept. TicketBox charges no fees. Never show it. |
| Organizer order / attendee CSV export | **no API** |
| Duplicate whole event | **no API** (duplicate performance exists) |
| Per-event sold/capacity in the directory | **no API** |
| KPI change vs previous period (organizer) | **no API** (admin only) |
| Ticket prices in currencies other than VND | **no API** |
| Manual single-guest add, guest CSV template | **no API** / not built |
| Gate scanner | Exists, but in `/staff` (role STAFF), outside this workspace |

---

## 4. Design system and style guidelines

Distilled from `frontend/src/app/tokens.css`, `DESIGN.md`, `components/ui/ui.css` and `AppShell.css`. Organizer uses the **same** tokens and `components/ui` library as Admin.

### 4.1 Colour (light / dark)

| Role | Light | Dark |
|---|---|---|
| Primary (selected nav, primary button, focus) | `#48496B` on `#FFFFFF` | `#C3C3EC` on `#2C2D4E` |
| Primary container (info tone, selected bg) | `#E8E8F4` / text `#2C2D4E` | `#48496B` / `#E8E8F4` |
| Page canvas (`surface`, `background`) | `#FFFFFF` | `#0B1220` |
| Card (`surface-container-lowest`) | `#FFFFFF` | `#162033` |
| Inset (`surface-container-low`) | `#F3F5F9` | `#0E1627` |
| Surface container / high | `#E9EDF3` / `#DDE2EA` | `#243047` / `#2F3E57` |
| Table header bg | `#E9EDF5` | `#263450` |
| Text / secondary text | `#111827` / `#475569` | `#F1F5F9` / `#A3B1C6` |
| Control border (`outline`) | `#8391A7` | `#7A8AA3` |
| Card border (`outline-variant`) | `#D3D9E3` | `#3B4A63` |
| Row divider | `#E4E8EF` | `#2A374D` |
| Success / container / on-container | `#4E660F` / `#EAF3D6` / `#263500` | `#B4D170` / `#394D00` / `#D0EE89` |
| Warning | `#9A5B00` / `#FEF3C7` / `#5C3400` | `#F2B84B` / `#4D3300` / `#FDE3A7` |
| Error | `#BA1A1A` / `#FFDAD6` / `#690005` | `#FFB4AB` / `#93000A` / `#FFDAD6` |
| Info tone | primary container (above) | — |
| Neutral tone | `#E9EDF3` bg / `#475569` text | — |
| Secondary (olive) / tertiary (coral) | `#4E660F` / `#B83B14` (containers `#EAF3D6` / `#FFEDE8`) | `#B4D170` / `#FFB59E` |

Accent palette (icon chips on KPI cards and stat tiles only, **never status**):

| Accent | Colour | Container | Text on container | Dark colour / container |
|---|---|---|---|---|
| green | `#2E7D4F` | `#DCF2E4` | `#134A2A` | `#6FD09A` / `#143F28` |
| orange | `#D4531C` | `#FFE5D8` | `#74280A` | `#FF9A6B` / `#4B2412` |
| teal | `#0E7A8F` | `#D4EFF4` | `#0A4553` | `#5FD3E6` / `#0F404B` |
| violet | `#6B4CC7` | `#EBE5FB` | `#38237C` | `#B9A4FF` / `#32275F` |
| blue | `#2563B8` | `#DBE8FB` | `#123A70` | `#8AB8FF` / `#1C3564` |

Chart series, in order: 1 `#48496B` navy, 2 `#2E9E63` green, 3 `#E8692A` orange, 4 `#1597AD` teal, 5 `#8160E0` violet, 6 `#E0A21F` amber. Track `#E2E5EA`. Dark: `#C3C3EC`, `#6FD09A`, `#FF9A6B`, `#5FD3E6`, `#B9A4FF`, `#F2C14E`; track `#334155`.

### 4.2 Surfaces and elevation

- Light page = **white**. Cards = white + **1px `#D3D9E3` border** + soft shadow `0 1px 2px rgb(15 23 42/.06), 0 2px 8px rgb(15 23 42/.05)`.
- An inset inside a card = `#F3F5F9` + 1px border, no shadow. A table or tile inside an inset flips back to white with its own border. Never put white on white or tint on tint without a border.
- Popover shadow `0 12px 32px rgb(15 23 42/.09)`. Panel `0 6px 24px rgb(15 23 42/.07)`. The primary button gets a navy glow `0 4px 14px rgb(72 73 107/.28)`.
- **Dark**: page `#0B1220` (darkest), card `#162033` (lifted), inset `#0E1627` with a border. Same hierarchy. The theme is persistent and user-selectable (account menu → Theme Light/Dark).

### 4.3 Typography (verified in tokens.css)

- Headings and KPI numbers: **Mulish**. Body, labels, nav, tables, controls: **Radio Canada** (not "Big", because it covers Vietnamese). Codes, IDs and order refs only: **Spline Sans Mono**. A local "TicketBox Dong" face is first in the stack so ₫ renders consistently. Numbers use `tabular-nums`.
- **Minimum readable size is 14 px.**

| Token | Size / line height | Weight | Use |
|---|---|---|---|
| display-lg | 40/48 (mobile 32/38), −0.5px | 700 Mulish | Rare hero numbers |
| headline-lg | 28/36, −0.25px | 700 Mulish | Page title (H1) |
| headline-md | 20/28, −0.15px | 700 Mulish | Card titles, section heads |
| title-md | 17/24 | 600 Mulish | Sub-titles, dialog titles |
| body-md | 15/22 | 400 | Default text, table cells |
| body-sm | 14/20 | 400 | Secondary text, captions |
| label-lg | 14/20 | 600 | Buttons, field labels |
| label-md | 14/20 | 500 | Nav pills, chips |
| label-sm | 14/18, +0.1px | 500 | Badges |
| mono-sm | 14/20 | 500 Spline Sans Mono | Order refs, transaction IDs |
| Table header | 15/20 | 700 | On `#E9EDF5`, with a bottom border |

### 4.4 Spacing, radii, sizes

- Gutters 4 / 8 / 16 / 20 / 24 px. Section gap 32. Page margin 24. Card padding 20. Page content gap 20.
- Radii: sm 6, default 8 (inputs, compact buttons), md 12 (inner sub-cards, KPI icon chip, thumbnails), lg 16 (cards, dialogs), xl 20, full pill (buttons, nav pills, badges, segmented controls, steppers).
- Header height 68 px. Control height 40 px (large 48). Narrow page max 1100 px (forms, queues, settings). **Full-width pages are not capped**: they use all space beside the nav.
- Motion: state 120 ms ease-out, enter 200 ms, exit 140 ms. Respect reduced motion.

### 4.5 Components (Stitch should draw these, matching `components/ui`)

- **Top bar**: opaque white, 1px bottom border, soft header shadow, sticky.
  - Left: brand mark (navy rounded square with a ticket icon) + "TicketBox" + "Organizer".
  - Centre: pill nav. Each pill has an icon + label (+ count badge). The active pill is a navy gradient with white text and a glow. A "More" pill opens a popover menu.
  - Right: organization switcher pill, a round outline icon button (settings), and an account chip (initials avatar, name, role "Organizer").
  - Sidebar option: 264 px white column with a right border, rows instead of pills, and a "More" group label.
- **Buttons**: pill shape, 40 px, 14 px semibold. Variants: **primary** (navy gradient + glow), **secondary/outline** (white, `#8391A7` border), **danger** and **warning** (tonal pills on the error/warning container), **ghost/text**. One primary per area. A round **IconButton** always has a label.
- **Badges**: pill, 14 px; tones success / warning / danger / info / neutral; optional leading dot for "live".
  - **Events show two badges**: lifecycle (Draft neutral, In review warning, Scheduled info, Live success + dot, Ended neutral, Cancelled danger) **and** sales (Not on sale neutral, On sale success, Sold out warning, Sales closed neutral).
  - CountBadge: a small round number pill in nav and tabs.
- **Tables**: white card block. Header row **bold 15px on tinted `#E9EDF5`**, rows 14px padding with hairline dividers, mono IDs, right-aligned numbers, sticky header. Loading, empty, filtered-empty and error states inside the card. Pagination pills.
- **KPI card**: white card; a 40 px rounded **accent icon chip** (green / orange / teal / violet / blue tints); label; a large Mulish value; optional delta (organizer: **omit deltas**, no API); hint line. **StatTile**: label + value on an inset.
- **Charts** (`BarChart`/`LineChart`):
  - A y-axis with compact money ticks ("₫40M") and gridlines; x-axis labels; value labels on bars when they fit.
  - A tooltip with exact values on hover and keyboard focus; a legend when there are several series; a **combo** of bars + a line on a secondary right axis.
  - Series colours chart-1…6. A hidden data table for screen readers.
- **SegmentedControl / Tabs**: pill group with 4px padding and a white container; the active segment is filled navy. A "chips" appearance with counts for queues.
- **FilterBar**: one white card with a pill search field (a **single focus ring** on the pill, none on the inner input), select pills, removable filter chips, "Clear all".
- **Dialogs**: 16 px radius, white, title + description + body + right-aligned actions. Destructive confirms say exactly what will happen.
- **Stepper**: a row of pill steps with a number circle. Done = check icon (clickable to revisit). Current = navy. To-do = outline.
- **DateRangePopover**: From and To calendars side by side, keyboard grid, Apply / Cancel.
- **DateTimePicker**: input + calendar popover + time list, with the time zone and GMT offset labelled beside it.
- **Toasts**: top-right under the header (offset 68 + 8 px), max 400 px wide, used for outcomes. Inline text is for validation.
- **Callout**: a tinted panel with an icon, title, text and actions, for guidance, warnings and impact previews. **EmptyState**: title + one line + one action.
- **Page header**: H1 28 px + one-line description + actions on the right. The **entity** variant (event) is a card with a poster thumbnail, title, badges and a meta line.
- Icons: lucide-react line icons (not Material Symbols).

### 4.6 Content rules

- English UI copy, sentence case, direct verbs ("Submit for review", "Pause sales").
- **Money**: always formatted for the currency of the value with `Intl.NumberFormat` (English: `₫3,500,000`; compact `₫4.6M`; USD display `$1,234.56`, marked approximate). Never hard-code `$`. Sales amounts are VND unless the organization chose USD display.
- Dates: venue time zone labelled. Times are 24-hour in Vietnam (e.g. "Sat, 14 Mar 2027 · 19:30 ICT").
- **No platform fee, commission or payout figures.** No fake metrics (no page views, conversion rate, ratings, social reach, waiting-room size or tier-split trends: none exist in the organizer API).

---

## 5. Google Stitch prompts

### 5.1 Generation order and index

Generate in this order, starting each session with 5.0. Core flow first, then dialogs and states. Each prompt is self-contained and under 2,500 characters (measured). Export to `docs/design/stitch/organizer/<screen_id>/code.html`.

| # | screen_id | Screen | Route | Page / components today | Inventory | Shared ui components | Notes |
|---|---|---|---|---|---|---|---|
| 5.0 | `design_system_shell` | Design system and app shell (paste first) | `all` | — | §— | AppShell (top bar, pills, More, account), tokens | Paste first |
| 5.1 | `dashboard` | Dashboard (all permissions) | `/organizer` | OrganizerOverviewPage, features/reporting/OverviewSales | §3.1 | PageHeader, KpiCard, Card, List/ListItem, Thumbnail, MeterBar, DataTable, Callout | KPI "Refund requests waiting" = refund list totalElements. Net/gross only with FINANCE. No deltas (no API). |
| 5.2 | `events_directory` | Events directory | `/organizer/events` | ConcertDirectoryPage | §3.2 | PageHeader, FilterBar, DataTable, Thumbnail, LifecycleBadge, SalesBadge, Pagination, Menu | Use lifecycle + sales from OperationsEventRow (already returned). |
| 5.3 | `create_event_info` | Create concert, step 1: Event information | `/organizer/events/new` | NewPerformanceEventPage + EventDetailsStep | §3.3, 3.4.1 | Stepper, Card, Field, TextArea, ClassificationPicker, EventPosterField, SegmentedControl | The sticky save bar is new; replace window.confirm with ConfirmDialog. |
| 5.4 | `schedule_venue` | Step 2: Schedule and venue | `/organizer/events/:id?step=schedule` | PerformanceScheduleForm, DateTimePicker | §3.4.2 | Card, Field, WorkspaceSelect, DateTimePicker, Callout | Calendar pickers already exist; restyle with tokens. |
| 5.5 | `ticket_setup_choice` | Step 3a: How will buyers choose tickets? | `/organizer/events/:id?step=tickets` | PerformanceTicketSetup, PerformanceWorkspace | §3.4.4, 3.4.5 | Card, radio cards (new library pattern: add to components/ui first), IconTile | Option cards are a missing library pattern. |
| 5.6 | `map_starter` | Map starter: Start your map | `/organizer/events/:id?step=tickets (map)` | PerformanceLayoutStarter | §3.4.6 | Card, radio cards, Field | — |
| 5.7 | `seat_map_editor` | Seat map editor | `/organizer/events/:id?step=tickets (map editor)` | PerformanceLayoutEditor, PerformanceMapCanvas | §3.4.7 | Card, IconButton, Menu, Field, List | Keep the editor logic; restyle only. Large-map tasks still open. |
| 5.8 | `tickets_stock` | Tickets and stock (ticket types and stock pools) | `/organizer/events/:id?step=tickets (Ticket types tab)` | PerformanceSaleEditor, PerformanceTicketTypeFields, PerformanceTicketSummary, TicketTabs | §3.4.5, 3.4.8 | StatTile, Tabs, Card inset, MoneyInput, SegmentedControl, Callout | Prices are VND only (API). |
| 5.9 | `assign_seats` | Assign seats | `/organizer/events/:id?step=tickets (Assign seats tab)` | PerformanceSeatAssignments | §3.4.9 | Tabs, Card, StackedBar, List, ConfirmDialog | — |
| 5.10 | `review_submit` | Step 4: Review performance and submit | `/organizer/events/:id?step=review` | ReviewPerformance (PerformanceWorkspace) | §3.4.10 | Callout, DescriptionList, DataTable, radio cards, DateTimePicker, Badge | — |
| 5.11 | `live_performance` | Released performance: sales controls, check-in, gate staff | `/organizer/events/:id?step=review&show=…` | PerformanceSalesPanel, PerformanceCheckinPanel, PerformanceStaffPanel | §3.4.11 | Card, StatTile, MeterBar, BarChart (horizontal) or list, DataTable, Badge | Check-in shows only after Check-in acknowledgement. |
| 5.12 | `reports_sales` | Reports: Sales | `/organizer/reports?view=sales` | OperationsReportsPage → SalesReport, SalesPeriodControls, TrendChart | §3.6.1 | Tabs, FilterBar, SegmentedControl, DateRangePopover, KpiCard, BarChart (combo), DataTable | Replace native date inputs and TrendChart. Money only with FINANCE. |
| 5.13 | `orders` | Orders and order detail | `/organizer/orders` | AdminOrdersPage(organizer) → OrderDirectory, OrderDetailPanel | §3.7 | PageHeader, FilterBar, StatTile, DataTable, Badge, Dialog (sheet), CopyableId | Order refs are DH-<number>. No export (no API). |
| 5.14 | `refund_requests` | Refund requests | `/organizer/refund-requests` | RefundRequestsPage | §3.8 | PageHeader, SegmentedControl chips (counts via totalElements per status), DataTable, Badge, TextArea | Today: a status select, not chips. |
| 5.15 | `members` | Members, permissions and invitations | `/organizer/members` | OrganizationMembersPage | §3.9 | PageHeader, DataTable, Badge, Card, Dialog, Field | Remove leftover account-ID strings. |
| 5.16 | `settings` | Organization settings | `/organizer/settings` | OrganizationSettingsPage | §3.10 | Page narrow, Card, Field, SegmentedControl, DisplayPreferences, Callout | Display card reuses DisplayPreferences. |
| 5.17 | `event_info_revision` | Event information for a released event (pending revision) | `/organizer/events/:id?step=event` | EventDetailsStep (released) | §3.4.1 | PageHeader entity, Callout, Card, Badge, ConfirmDialog | Live/proposed comparison exists today. |
| 5.18 | `add_dates_dialog` | Dialog: Add several dates | `/organizer/events/:id (More → Add dates)` | scheduling/AddDatesDialog, MultiDatePicker | §3.4.3 | Dialog, MultiDatePicker, Field | — |
| 5.19 | `venues_duplicate_pricing` | Dialogs: Venues library, Duplicate performance, Apply pricing | `/organizer/events/:id (More menu)` | VenueLibraryDialog, DuplicateDialog, ApplyPricingDialog | §3.4.3 | Dialog, Field, List, Callout | — |
| 5.20 | `sales_control_dialogs` | Dialogs: pause sales and request cancellation or postponement | `/organizer/events/:id (Sales controls)` | PerformanceSalesPanel dialogs | §3.4.11 | Dialog, SegmentedControl, DateTimePicker, Callout, Badge | — |
| 5.21 | `guests` | Step 5: Guests (guest list import) | `/organizer/events/:id?step=guests` | PerformanceGuests, features/guest-lists/* | §3.4.12 | Card, DataTable, Badge, Dialog, EmptyState | No template or manual add (no API). |
| 5.22 | `reports_statements` | Reports: Statements (and issue dialog) | `/organizer/reports?view=statements` | StatementsView | §3.6.4 | Tabs, DataTable, Badge, ConfirmDialog, DescriptionList, Callout | Number format TBS-YYYY-NNNNNN, revisions -R2. |
| 5.23 | `reports_reconciliation` | Reports: Reconciliation | `/organizer/reports?view=reconciliation` | ReconciliationPage (embedded and /organizer/reconciliation) | §3.6.3 | Tabs, FilterBar, DateRangePopover, StatTile, DataTable, Badge | — |
| 5.24 | `reports_operations` | Reports: Operations | `/organizer/reports?view=operations` | OperationsReportsPage → OperationalReport | §3.6.2 | Tabs, FilterBar, DateRangePopover, DataTable, Badge | Replace datetime-local inputs. |
| 5.25 | `dashboard_limited` | Dashboard: new organization and limited permissions | `/organizer` | OrganizerOverviewPage | §3.1, 1.4 | Card, MeterBar, ListItem, Callout, ButtonLink | The setup checklist is new; build it from the profile, event directory and members APIs (no dedicated API). |
| 5.26 | `events_directory_empty` | Events directory: first run, filtered empty, error | `/organizer/events` | ConcertDirectoryPage | §3.2 | EmptyState, Callout, FilterBar | Same copy as today. |
| 5.27 | `access_states` | Access states and support banner | `/organizer (various)` | RequireOrganizationMembership, RequireOrganizationGrant, PerformanceEventAccessHelp, OperationsLayout banner | §1.3, 1.4 | EmptyState, Callout, AppShell banner | Name the missing grant in every locked state. |
| 5.28 | `legacy_summary` | Legacy concert summary (read-only) | `/organizer/events/:id (legacy performance)` | LegacyConcertSummary | §3.4 | PageHeader entity, Callout, DescriptionList, DataTable | Read-only. |
| M1–M4 | `m_*` | Mobile (390) | see 5.3 | — | — | AppShell drawer | Phone layouts |

Add a short Organizer table to `docs/design/README.md` built from the index above (mockup, route/page, reference png, shared components, migration notes). Record each "no API" item as a follow-up instead of building it.

### 5.2 Prompts

Each prompt below is ready to paste. The number and character count are in the heading.

#### 5.0 `design_system_shell`: Design system and app shell (paste first) (2480 chars)

```text
Design system for "TicketBox Organizer", the workspace where Vietnamese event organizers create events, sell tickets and track sales. Desktop 1440px. Light theme. English UI copy, Vietnamese names and venues. Calm and operational.

Colours: page canvas pure white #FFFFFF. Cards white with a clearly visible 1px border #D3D9E3, radius 16px, soft shadow (0 1px 2px rgba(15,23,42,.06), 0 2px 8px rgba(15,23,42,.05)). Inset panels inside cards #F3F5F9 with a 1px border, no shadow. Text #111827, secondary #475569, control borders #8391A7, row dividers #E4E8EF. Primary deep slate-indigo #48496B with white text. Status tones as pill badges: success #EAF3D6/#263500, warning #FEF3C7/#5C3400, danger #FFDAD6/#690005, info #E8E8F4/#2C2D4E, neutral #E9EDF3/#475569. Accent icon chips (never for status): green #DCF2E4/#134A2A, orange #FFE5D8/#74280A, teal #D4EFF4/#0A4553, violet #EBE5FB/#38237C, blue #DBE8FB/#123A70. Chart series in order: #48496B, #2E9E63, #E8692A, #1597AD, #8160E0, #E0A21F.

Type: headings and big numbers Mulish 700 (H1 28px, card titles 20px, sub-titles 17px semibold). Body Radio Canada 15px, secondary 14px. Nothing smaller than 14px. Order codes and IDs in Spline Sans Mono 14px. Tabular numbers. Line icons.

Shapes: buttons, nav items, badges, segmented controls and steppers are full pills. Inputs 40px tall with an 8px radius. Inner sub-cards 12px. Gutters 16/20/24px, page margin 24px. Full-width pages use all the space beside the navigation.

Buttons: primary = navy gradient pill with a soft navy glow; secondary = white pill with a grey border; danger and warning = tonal pills; ghost = text. One primary per area.

App shell: sticky opaque white top bar, 68px tall, with a bottom border. Left: a navy rounded-square logo with a ticket icon, "TicketBox" and a muted "Organizer" label. Centre: pill navigation with icon + label: Dashboard, Events (warning count 2), Orders, Refunds (info count 3), Reports, More (menu: Members, Settings). The active pill is a filled navy gradient with white text. Right: an organization switcher pill (building icon, "Sóng Nhạc Entertainment", chevron), a round outline settings icon button, and an account chip (avatar "MA", "Nguyễn Minh Anh", "Organizer").

Tables: bold 15px header row on #E9EDF5, hairline rows, numbers right-aligned. Toasts top-right under the bar.

Money is formatted per currency, for example ₫3,500,000 or compact ₫4.6M. Never use "$" for VND. Never show platform fees, commission or payouts.
```

#### 5.1 `dashboard`: Dashboard (all permissions) (2277 chars)

```text
Screen: Organizer dashboard.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Dashboard" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Page header: H1 "Sóng Nhạc Entertainment", sub-line "Updated 14:05 (ICT)". Right: primary button "Create concert" with a plus icon.

Row 1, four KPI cards, each with a 40px rounded accent icon chip, a label, a big Mulish value and a hint line. No percentage change arrows. Cards:
- "Net sales today" ₫182,400,000 (green chip), hint "₫196,000,000 gross"
- "Tickets sold today" 214 (blue)
- "Net sales, last 7 days" ₫1.26B (orange), hint "1,482 tickets"
- "Refund requests waiting" 3 (violet), hint "Open refund requests"

Row 2, two columns (8/4):
Left card "On sale now" with "Open sales report" on the right. A list of 4 rows, each with a 3:4 poster thumbnail, title, date and venue, a sell-through meter bar and a figure "68% sold to date (1,224 of 1,800)". Sample: "Hoàng Lan Live in Concert 2027", Sat 14 Mar 2027 · 19:30, Nhà hát Hòa Bình; "Saigon Jazz Nights", Fri 20 Mar 2027, Nhà hát Thành phố; "Bolero Chiều Thu", Nhà hát Lớn Hà Nội; "Sóng Đêm Festival 2027", SECC Quận 7.
Right card "Needs your attention": a grouped list of inset rows with warning/info badges:
- "Changes requested" (2): "Rap Underground Tour, Đà Nẵng" with the reviewer note "Poster has a third-party logo".
- "In preparation" (3): draft titles, each with "Continue setup".
- "Refund requests" (3) linking to Refunds.

Row 3, full width card "Next seven days": a table with Performance, Starts (date, time ICT), Venue, Sold (meter), Check-in ("312 of 1,180 checked in", or "Check-in starts at doors"). 3 rows.

Row 4, card "Organization tools": secondary pill links "View financial reports", "Orders and tickets", "Members", "Organization settings".

Each card can load and fail on its own: show one card in an error state ("Could not load this section." + "Try again").

Do not include fees, commission, payouts, page views, conversion rates, ratings or "vs last period" deltas.
```

#### 5.2 `events_directory`: Events directory (1957 chars)

```text
Screen: Events directory.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Page header: H1 "Your events", sub-line "Concerts and their performances". Right: primary "Create concert".

Filter bar card: a pill search "Search concerts" with one focus ring, a status select pill (All statuses, Draft, In review, Changes requested, Scheduled, On sale, Sold out, Past, Cancelled), a removable chip "Status: On sale" and "Clear all".

Data table card, columns:
1. "Concert": 40x53 poster thumbnail, bold title, muted "3 performances".
2. "Next show": "Sat, 14 Mar 2027 · 19:30".
3. "Status": two pill badges side by side, lifecycle + sales (for example "Live" success with a dot + "On sale" success; "Scheduled" info + "Not on sale"; "In review" warning; "Draft" neutral; "Ended" + "Sales closed"; "Cancelled" danger). Under it, for changes requested, a warning line "Changes requested: Poster has a third-party logo". For a pending content edit, a small info badge "Content change in review".
4. "Actions": a primary small pill "Open", secondary "Preview" and "Report", or a kebab menu.

8 rows: Hoàng Lan Live in Concert 2027 (Nhà hát Hòa Bình), Saigon Jazz Nights (Nhà hát Thành phố), Bolero Chiều Thu (Nhà hát Lớn Hà Nội), Sóng Đêm Festival 2027 (SECC Quận 7), Rap Underground Tour, Đà Nẵng (Cung Thể thao Tiên Sơn), Indie Hà Nội Weekend (Hanoi Rock City), Kịch: Người Đàn Bà Điên (Nhà hát Kịch Việt Nam), Family Magic Show (Nhà văn hóa Thanh niên).

Footer: "128 results" and pagination pills.

Do not add per-event revenue, sold-out percentages, event codes like EVT-1234, or a duplicate-event action (no data for them).
```

#### 5.3 `create_event_info`: Create concert, step 1: Event information (2174 chars)

```text
Screen: Create concert, step 1 Event information.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Top: back link "← Your events", H1 "Create concert", a pill Stepper with 1 "Event information" current and 2 to 5 (Schedule and venue, Tickets and map, Review performance, Guests) as to-do.

Two columns (8/4). Left: the form in stacked cards.
Card "Basics": "Title" text field (required, value "Hoàng Lan Live in Concert 2027"). Classification row: "Category" searchable select (Concerts), "Main genre" searchable combobox (Ballad), "Additional genres" tag input with removable chips "V-Pop" and "Acoustic" (max 3). Hint: "A category and a main genre are needed before a performance can be submitted for release."
Card "Description and translations": "Description (optional)" textarea, plus collapsible "English" and "Tiếng Việt" groups, each with a title and description field.
Card "Artist biography": a large textarea with a counter "1,240 of 20,000", and an inset "Draft the biography from a PDF" with a "Choose PDF" button, the note "Scanned PDFs without text cannot be read." and a disabled state "Save the event first, then you can generate a biography from a PDF here."
Card "Buyer information": "Age rating" segmented control (Not set, All ages, 13+, 16+, 18+) and "Refund policy" textarea with "312 of 2,000 characters".

Right column, sticky: card "Poster" with a drop zone ("JPEG, PNG or WebP"), two previews "Card (3:4)" and "Banner (16:9)" of a concert photo, a focal-point dot with the help text "Drag the dot to the main subject. Arrow keys also move it.", "Reset to centre" and "Remove poster".

Sticky footer bar inside the page: left "Unsaved changes" with a dot; right secondary "Cancel" and primary "Save and continue".

Show one inline validation example: an empty Title with the red helper "Enter a concert title."
```

#### 5.4 `schedule_venue`: Step 2: Schedule and venue (2246 chars)

```text
Screen: Event workspace, step 2 Schedule and venue, for a draft performance.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Event workspace frame: back link "← Your events"; entity header card (poster thumb, H1 "Hoàng Lan Live in Concert 2027", badges, "Preview" button); performance bar (select "Current performance: Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình · Draft", "Add performance", "More" menu); pill Stepper: 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests. Step 2 is current.

Card "Venue": a searchable select "Venue / space", value "Nhà hát Hòa Bình · Main hall", with the address "240 Đường 3 Tháng 2, Quận 10, TP. Hồ Chí Minh" below. Links "Use the current venue again" and "+ Add venue". A time-zone line: "Time zone: Asia/Ho Chi Minh (GMT +7)" with a text link "Change time zone".

Card "Performance and doors", three date-time fields in a row. Each is an input with a calendar icon, the value "Sat, 14 Mar 2027 · 19:30" and a small zone label "Asia/Ho Chi Minh (GMT +7)":
- "Show starts". Show its calendar popover open: a March 2027 month grid with the 14th selected in navy, weekday headers, prev/next arrows, and a time list (19:00, 19:15, 19:30 highlighted, 19:45).
- "Show ends", with a ghost shortcut chip "Show ends 2 hours later".
- "Doors open (optional)", with a shortcut chip "Doors open 30 minutes before".

Card "Sale schedule and limits": "Sale opens at" (shortcut "Start sales when published"), "Sale closes at" (shortcut "Close sales when the show starts"), "Ticket limit per account" number stepper (6), and a checkbox "Show on the public event page after publication".

Validation example on "Sale closes at": a red border and "Ticket sales must close by the show start time." Top summary in a danger Callout: "Check the highlighted times before continuing."

Footer: primary "Save and continue".

No raw timestamp text boxes.
```

#### 5.5 `ticket_setup_choice`: Step 3a: How will buyers choose tickets? (2147 chars)

```text
Screen: Event workspace, step 3 Tickets and map, first visit: choosing the selling model.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Event workspace frame: back link "← Your events"; entity header card (poster thumb, H1 "Hoàng Lan Live in Concert 2027", badges, "Preview" button); performance bar (select "Current performance: Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình · Draft", "Add performance", "More" menu); pill Stepper: 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests. Step 3 is current.

Card: title "How will buyers choose tickets?", sub-line "You can change this later while the performance is a draft."
A 2x2 grid of large selectable option cards (radio cards: 16px radius, 1px border; selected = navy 2px border, a navy check circle and a tinted background). Each has an accent icon chip, a title, one line of help and a tiny schematic illustration:
1. "General admission": "Buyers choose a ticket and quantity. Set a capacity for the room." (users icon, green). Schematic: one block.
2. "Admission by zone": "Buyers choose a standing or unnumbered area, such as Floor or VIP." (layers icon, orange). Schematic: stage + 2 zones.
3. "Reserved seats": "Buyers choose a numbered seat. Set the price by row, section or individual seat." (armchair icon, teal). Schematic: rows of dots.
4. "Zones and reserved seats": "Buyers can choose a standing zone or a numbered seat on the same map." (map icon, violet). Selected.

Below, a two-task progress panel (two inset rows with status icons):
- "Seating map": "Add at least one way for buyers to choose a place" (to-do) with the button "Continue to map".
- "Tickets and pricing": "Add ticket prices and quantities" (to-do, disabled until the map is saved).

Footer: secondary "Cancel", primary "Continue".
```

#### 5.6 `map_starter`: Map starter: Start your map (2059 chars)

```text
Screen: "Start your map", the first-run template picker for the seating map.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Event workspace frame: back link "← Your events"; entity header card (poster thumb, H1 "Hoàng Lan Live in Concert 2027", badges, "Preview" button); performance bar (select "Current performance: Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình · Draft", "Add performance", "More" menu); pill Stepper: 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests. Step 3 is current.

Card title "Start your map", text "Choose a starting point. Everything stays editable, and nothing is saved until you save the layout."

Section "Saved templates for this venue space": 2 small template cards with mini map thumbnails: "Hòa Bình full house (2,100 seats)" and "Hòa Bình stalls only", each with "Use template".

Section "Starter layouts": 3 larger cards in a row with SVG previews (stage bar at the top, grey zones, seat dots):
1. "Standing floor + seated stands": "A stage, a standing floor and two seated side stands." Selected (navy border). Its expanded inset shows size inputs: "Standing floor capacity" 1,200; "Rows per stand" 12; "Seats per row" 24; a checkbox "Leave a center aisle". Live total: "576 seats and 1,200 standing places". Primary button "Use this layout".
2. "Numbered theatre": "A stage and one seating section with lettered rows and numbered seats."
3. "Arena": "A stage, a standing floor and up to four seated stands around it."

Row of two secondary option tiles: "General admission without a map" and "Blank canvas".

Footnote in muted text: "Starter layouts are generic shapes. For an exact venue, save a template or draw over a background image."
```

#### 5.7 `seat_map_editor`: Seat map editor (2266 chars)

```text
Screen: seating map editor (the core authoring tool). Wide layout: compact page header, then a three-pane editor filling the width.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Compact header: back link "← Ticket setup", title "Venue layout · Hoàng Lan Live in Concert 2027", totals "6 sections · 1,776 seats", "Unsaved changes" dot, secondary "Save as a venue template", primary "Save layout".

Left pane (280px) "Zones", an accessible list: Stage; "Floor" Standing zone, capacity 1,200; "Stand A" Seated section, 288 seats; "Stand B" 288 seats; "Balcony" 600 seats; "VIP box" 24 seats. Each row has a kind badge, a count and a kebab menu. A search field on top. Below: collapsible "Import or reuse a map" with "Import interactive SVG", "Floor plan image", "Import seats from CSV", "Venue template", and "Download sample CSV / SVG" links.

Centre canvas (light grey grid, rounded card): a stage rectangle at the top, a standing floor polygon, two curved seated stands with rows of small circular seats, and a selected stand with a navy outline and resize/rotate handles. Floating toolbar on top: Select, Pan, "Add to the map" menu (Standing zone, Seated section, Stage, Walkway; Rectangle, Polygon, Arc), Duplicate, Rotate left/right, Align, Undo, Redo, Snap to grid toggle. Bottom-right zoom: −, 100%, +, "Fit map", full screen. Seat legend: Available, Accessible, Restricted view, Blocked.

Right pane (320px) "Properties" for "Stand A": Display name, Type "Seated section", Outline "Arc", inner/outer radius, start angle, sweep. Inset "Seats": Number of rows 12, Seats per row 24, First seat number 1, "Leave a center aisle" checkbox, primary "Generate 288 seats", link "Draw a custom row". Inset "Transform": Rotate by (°), "Smooth outline". When a seat is selected: "Row C, seat 14" with toggles "Accessible seat", "Restricted view", "Block this seat".

Toast: "Created 12 rows and 288 seats." No x/y coordinate fields.
```

#### 5.8 `tickets_stock`: Tickets and stock (ticket types and stock pools) (2465 chars)

```text
Screen: Tickets and stock editor (draft performance, zones and reserved seats).
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Event workspace frame: back link "← Your events"; entity header card (poster thumb, H1 "Hoàng Lan Live in Concert 2027", badges, "Preview" button); performance bar (select "Current performance: Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình · Draft", "Add performance", "More" menu); pill Stepper: 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests. Step 3 is current.

Summary strip of StatTiles: Selling model "Zones and reserved seats", Total capacity 1,776, Ticket types 5, Prices ₫650,000 to ₫3,500,000.
Tabs (pill): "Ticket types" (active) and "Assign seats" (count badge 24 unassigned).

Card "Tickets and stock", with an expanded info inset "How stock pools work": "Ticket types in the same pool share its places: with 500 places, Early bird and Standard together sell at most 500."
Header buttons: "Add standing area", "Add general admission", "Add seated ticket type".

Pool cards (stacked insets):
1. "Floor" (badge "Standing area") with Section "Floor" and Capacity 1,200. Rows: "Floor Early bird" ₫650,000, badge "Own sale window", On sale toggle; "Floor Standard" ₫950,000. Row actions: Edit, menu (Add an early bird, Remove). Link "+ Add ticket type to Floor".
2. "Stand A + B" (badge "Reserved seats", "576 seats"): "Stand Premium" ₫1,800,000 "Min 2" badge; "Stand Standard" ₫1,200,000.
3. "VIP box" (24 seats): "VIP Package" ₫3,500,000.

One ticket type open in edit mode as an inset form: "Ticket type name"; "Price in VND" money input showing "₫1,200,000"; "Minimum per order" 2 ("Use 2 for pair tickets."); "Description for buyers (optional)" with "48 of 500 characters"; "Advanced": "Sell from stock pool", "When is it on sale?" segmented (Whole sale period / Early bird (until a date) / Final days before sales close / Starts later / Custom), "Early bird ends on" calendar field. Button "Done".

Warning Callout: "Capacity 1,776 is above the venue hint 1,700. You can still save."
Footer: secondary "Save sale", primary "Save and review".
```

#### 5.9 `assign_seats`: Assign seats (2328 chars)

```text
Screen: Assign seats to ticket types on the map.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Event workspace frame: back link "← Your events"; entity header card (poster thumb, H1 "Hoàng Lan Live in Concert 2027", badges, "Preview" button); performance bar (select "Current performance: Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình · Draft", "Add performance", "More" menu); pill Stepper: 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests. Step 3 is current. Tabs: "Ticket types" and "Assign seats" (active).

Top inset: "Assign seats to" as a row of selectable pill chips, one per seated ticket type, each with a colour swatch from the chart palette and a seat count: "Stand Premium · 240 seats" (selected, navy ring), "Stand Standard · 312 seats", "VIP Package · 24 seats". Help text: "Pick a ticket type, then click seats to assign them." Live status line: "Assigning seats to Stand Premium. Click seats to add them."

Main area, two columns (8/4):
Left: the map canvas card. Stage at the top; Stand A and Stand B seat grids coloured by ticket type (navy, green, orange), unassigned seats as hollow grey circles, blocked seats crossed. A drag-selection rectangle over part of row C. Zoom controls and "Fit map".
Right: card "Seat counts by ticket type", a stacked bar plus rows: Stand Premium 240, Stand Standard 312, VIP Package 24, and "24 unassigned seats" in warning. Below it, the accessible row list for "Stand A" (collapsible rows): "Row A · 24 seats" with "Assign unassigned seats in row A" and "Change the price for all of row A"; "Row B"…; "Show more rows". Section actions: "Assign remaining seats in section", "Change the price for the whole section".

Confirm dialog example (small, at the side): "Use the selected price for 18 seats? This replaces any price assignments that differ." Buttons Cancel and primary "Apply".

Toast: "Applied Stand Premium to 18 seats. Save tickets to keep the changes."
Footer: primary "Save sale".
```

#### 5.10 `review_submit`: Step 4: Review performance and submit (2381 chars)

```text
Screen: Review performance before release.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Event workspace frame: back link "← Your events"; entity header card (poster thumb, H1 "Hoàng Lan Live in Concert 2027", badges, "Preview" button); performance bar (select "Current performance: Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình · Draft", "Add performance", "More" menu); pill Stepper: 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests. Step 4 is current; steps 1 to 3 are checked.

Left column (8/12):
Danger Callout "Complete these items before publishing." with 2 rows, each with a text link: "Choose a category and main genre for the event." → "Fix in Event information"; "24 seats need a ticket type." → "Fix in Tickets".
Card "Show", a description list: Title; How buyers choose tickets "Zones and reserved seats"; Venue space "Nhà hát Hòa Bình · Main hall"; Show times "Sat, 14 Mar 2027 · 19:30 to 22:00"; Doors open at "18:30"; Venue time zone "Asia/Ho Chi Minh (GMT +7)".
Card "Sales": Sales window "Mon, 5 Jan 2027 10:00 to Sat, 14 Mar 2027 19:30"; Ticket limit per account 6; Public listing "Shown after publication".
Card "Tickets": Mapped sections 6; Total sellable inventory 1,776; a table of active ticket types: Name, Pool, Price, Sale window (Floor Early bird ₫650,000 until 31 Jan; Floor Standard ₫950,000; Stand Premium ₫1,800,000; Stand Standard ₫1,200,000; VIP Package ₫3,500,000).

Right column (4/12), sticky card "When should this performance go public?":
Radio cards: "Release as soon as approved" and "Release at a scheduled time" (selected), with a "Public release time" calendar field "Mon, 5 Jan 2027 · 09:00 (GMT +7)" and shortcut chips "In 15 minutes" and "When sales open".
Primary button "Submit for review" (disabled while issues remain). Secondary "Preview".

Second small frame, after submitting: card "Publication status" with the badge "Awaiting review" (warning), rows "Ticketing: Waiting for sync" and "Check-in: Synced", and the toast "Publication submitted."
```

#### 5.11 `live_performance`: Released performance: sales controls, check-in, gate staff (2329 chars)

```text
Screen: Event workspace for an on-sale performance happening tonight.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Event workspace frame: back link "← Your events"; entity header card (poster thumb, H1 "Hoàng Lan Live in Concert 2027", badges, "Preview" button); performance bar (select "Current performance: Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình · Draft", "Add performance", "More" menu); pill Stepper: 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests. Header badges "Live" (success, dot) and "On sale". Step 4 is current.

Row 1, two cards:
Card "Publication status": badge "Public" (success); rows "Ticketing: Synced", "Check-in: Synced"; secondary link "Open public event".
Card "Sales controls": status line "On sale"; buttons warning-tonal "Pause sales" and secondary "Request cancellation or postponement". Muted note: "Sales controls close when doors open. Contact TicketBox for help with this performance."

Row 2, card "Check-in" (full width), header right: "Updated 19:42" and a "Refresh" icon button.
- A big progress figure "1,148 of 1,776 valid tickets admitted" with a meter bar (65%).
- Three StatTiles with accent chips: "Online admissions 1,102", "Offline admissions 46", "Guests checked in 38 of 60" (note: "Guests are counted separately from ticket progress.").
- Left: "Admissions per gate" horizontal bars: Cổng A 512, Cổng B 438, Cổng VIP 198.
- Right: table "Recent admissions" (the 10 newest): Time (19:41:58), Gate, Ticket (mono reference), Type (Floor Standard), Staff (Trần Quốc Bảo).
- Footnote: "Times are shown in the venue time zone (Asia/Ho Chi Minh)."

Row 3, card "Gate staff": an assigned list (avatar, name, email, "Assigned 12 Mar 2027", danger-ghost "Revoke access"): Trần Quốc Bảo, Lê Thu Hà, Phạm Gia Huy. An add row: searchable "Search by name or email" + primary "Assign staff".

Show a stale-data variant of the check-in header in a small frame: warning badge "Not current. Last updated 19:20."
```

#### 5.12 `reports_sales`: Reports: Sales (2187 chars)

```text
Screen: Reports, Sales view.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Reports" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Page header: H1 "Reports"; right: secondary "Orders". Below, a pill tab row: Sales (active), Operations, Reconciliation, Statements.

Filter card: searchable "Event" select (All events) and "Performance" select (All performances); a period SegmentedControl: Today, Last 7 days, Last 30 days (active), This month, Custom. The Custom option opens a date-range popover (two month calendars, Apply / Cancel). Right: secondary "Export CSV" and "Export PDF".
Caption line: "6 Feb 2027 – 7 Mar 2027 · Asia/Ho Chi Minh" with an info icon. A warning Callout: "Provisional: some performances haven’t ended yet, so these figures can still change."

KPI row (4 cards with accent icon chips, no deltas): "Net sales" ₫4,286,500,000 (green); "Gross sales" ₫4,512,000,000 (blue), hint "Refunds ₫225,500,000"; "Net tickets" 3,912 (orange), hint "4,104 sold · 192 refunded"; "Sell-through (to date)" 71% (violet), hint "5,520 sellable tickets, counted to date". Small line: "Orders 2,377".

Card "Trend" with a "Group by" segmented control (Hour, Day, Week): a combo chart with net sales as navy bars (y-axis ₫0 to ₫400M, compact ticks) and net tickets as a green line on the right axis, x-axis by day, a hover tooltip "Sat 1 Mar: ₫386,200,000 net · 352 tickets", and a legend.

Two tables side by side: "By performance" (Performance, Sold, Refunded, Net, Sell-through, Net sales, a "Provisional" badge) and "By ticket type" (Ticket type, Sold, Refunded, Net, Gross, Refunds, Net sales). Use the Hoàng Lan, Saigon Jazz Nights and Bolero Chiều Thu performances and ticket types such as VIP Package ₫3,500,000. Pagination "1–10 of 14".

Include one footnote: "Sales count on the payment date and refunds on the refund date, in the Asia/Ho Chi Minh timezone." No fees, payouts or commission.
```

#### 5.13 `orders`: Orders and order detail (1971 chars)

```text
Screen: Orders and tickets, with an order detail side panel open.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Orders" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Page header: H1 "Orders and tickets", sub-line "Orders for Sóng Nhạc Entertainment".
Filter bar card: a "Search by" select pill (Order reference / Buyer email / Transaction ID) joined to a pill search input, "Search", ghost "Clear search"; an event then performance picker ("Hoàng Lan Live in Concert 2027 · Sat, 14 Mar 2027"); an "Order status" select (All, Awaiting payment, Paid, Expired, Cancelled, Payment failed, Refunded); a "Refresh" icon button.

Three StatTiles: Total orders 1,284; Paid 1,201; Paid value ₫2,940,000,000. Muted caption: "For the orders shown".

Data table: Order (mono "DH-104582"), Event, Status badge (Paid success, Awaiting payment neutral, Refunded info, Payment failed danger, Expired neutral), Total (right-aligned ₫), Created ("7 Mar 2027 · 21:14"), Actions "Details" (eye icon). 10 rows. Pagination "1,284 orders · Page 1 of 65".

Right side panel (480px, modal sheet with a close X): small label "Order", title "Hoàng Lan Live in Concert 2027". Facts: Reference (mono), Status badge, Total ₫7,000,000, Created, Payment due. Table "Items": Ticket type, Qty, Unit price, Subtotal (VIP Package · 2 · ₫3,500,000 · ₫7,000,000). Sections: "Tickets" (2 mono refs with status "Valid" and issued time), "Payment" (provider MoMo, state Paid, amount, transaction id, verified 21:15), "Refund cases" (none), "Email delivery" (Sent 21:15).

Empty and error examples: "No matching orders" and "Could not load orders." Do not add an "Export CSV" button, buyer phone search or fees (not available).
```

#### 5.14 `refund_requests`: Refund requests (1860 chars)

```text
Screen: Refund requests queue for finance members.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Refunds" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Page header: H1 "Refund requests". Description: "Approve to send a request to our team for the refund, or decline with a note the buyer will see. Buyers can request a refund until 24 hours before doors open."
Chip-style SegmentedControl with counts: Waiting 3 (active), Approved 12, Declined 4, Refunded 9, All.

Optional summary inset (one line, from sales data): "Refunds this month: ₫225,500,000 of ₫4,512,000,000 gross."

Data table card:
- "Event and order": event title in bold, mono order ref "DH-104582", amount "₫7,000,000"
- "Reason": the buyer's text, for example "Tôi bị trùng lịch công tác, xin hoàn vé." truncated to 2 lines
- "Requested": "6 Mar 2027 · 10:12" with a muted "2 days ago"
- "Status": badge "Waiting" (warning), with a small "Buyer request" or "Postponement" origin tag
- "Actions": primary small "Approve" and danger-tonal "Decline"
4 rows.

One row expanded inline in decline mode: a textarea "Note for the buyer (required)" ("Theo chính sách, vé không được hoàn sau ngày 1/3."), buttons "Cancel" and danger "Send decline".
One approved row shows a warning line "The refund case is not open yet. Retry the hand-off." with the secondary "Retry hand-off".

Pagination: "Page 1 of 1".
Toast: "Request approved. Our team will confirm the refund."

Locked variant (small frame): an EmptyState with a lock chip, "You need the finance permission to manage refund requests." and "Back to dashboard".
```

#### 5.15 `members`: Members, permissions and invitations (2126 chars)

```text
Screen: Members of the organization, with the permission editor open and an invite dialog.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "More" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav. (Members is inside More.)

Page header: H1 "Members", sub-line "6 members", primary "Invite member".

Left (8/12): card "Member directory" with a pill search "Search members" and a refresh icon button. Table: Member (initials avatar, full name, email), Permissions (chips: "Manage events", "View orders and revenue", "Manage members", "Scan tickets for assigned performances"), Status ("Active" success or "Account locked" neutral), and an "Edit permissions" button. Rows: Nguyễn Minh Anh (all four), Trần Quốc Bảo (Scan tickets), Lê Thu Hà (Manage events), Phạm Gia Huy (View orders and revenue), Võ Thanh Tâm (Manage events, View orders and revenue), Đặng Ngọc Lan (Scan tickets).

Right (4/12), sticky panel "Edit permissions for Lê Thu Hà": four checkbox rows, each with its label and a one-line explanation ("Manage events: create concerts, edit seating and tickets, submit for review"; "View orders and revenue: orders, refunds, sales amounts, statements"; "Manage members: invite people and change permissions"; "Scan tickets for assigned performances: work a gate with the staff app"). Primary "Save permissions", danger-ghost "Remove member".

Card below the table: "Pending invitations" (email, "Expires 12 Mar 2027", "Delivered" or "Not delivered yet" badge, "Resend link").

Invite dialog (small, at the side): "Invite member". Textarea "Work emails, one per line" (two emails) with the hint "Enter up to 50 work emails.", the same four permission checkboxes, primary "Create invitation". A result list beneath: "lan@songnhac.vn: invitation sent", "bao@songnhac.vn: already a member".

Toast: "Permissions updated." No "account ID" fields.
```

#### 5.16 `settings`: Organization settings (2217 chars)

```text
Screen: Organization settings (narrow page, max 1100px, centred).
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "More" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav. (Settings is inside More.)

Page header: H1 "Organization settings". Left: a sticky section index (pill list "Settings sections"): Profile, Statement details, Reporting, Display. Right: stacked cards.

Card "Profile", with an "Unsaved changes" dot badge in the header:
- "Display name": read-only "Sóng Nhạc Entertainment", help "The name was approved by TicketBox and appears on buyer pages. To change it, contact TicketBox." and the link "Contact TicketBox".
- "Contact email" (hello@songnhac.vn), "Contact phone" (+84 28 3822 1234), "Website" (https://songnhac.vn, hint "Start with https://").
- Logo block: a 96px square logo preview, buttons "Upload logo" and "Remove logo", help "JPEG, PNG or WebP, up to 2 MB, at least 128 by 128 pixels. Shown on statements."
- Primary "Save profile".

Card "Statement details": help "Printed on settlement statements. If they are empty, statements show the display name." Fields: Legal name ("Công ty TNHH Sóng Nhạc Giải Trí"), Tax code ("0312345678", hint "10 digits, or 10 digits, a hyphen and 3 digits."), Billing address (textarea). Primary "Save statement details".

Card "Reporting": a searchable time zone select ("Asia/Ho Chi Minh (GMT +7)"), help "Reports group sales by day in this timezone. A single performance uses its venue timezone."; "Display currency" segmented VND (₫) / USD ($), help "Reports show amounts in this currency. Stored amounts stay in VND." Primary "Save reporting settings".

Card "Display" (personal): Theme segmented Light / Dark; Navigation segmented Top bar / Sidebar.

Read-only variant on one card: an info Callout "Only members who manage members can change this. Ask a manager of your organization." with the fields disabled.

Toast: "Settings saved". No bank account or payout fields.
```

#### 5.17 `event_info_revision`: Event information for a released event (pending revision) (2180 chars)

```text
Screen: Event workspace, step Event information for an event that is already on sale. Edits go through TicketBox review.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Event workspace frame: back link "← Your events"; entity header card (poster thumb, H1 "Hoàng Lan Live in Concert 2027", badges, "Preview" button); performance bar (select "Current performance: Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình · Draft", "Add performance", "More" menu); pill Stepper: 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests. Step 1 is current; steps 2 and 3 show check marks. Header badges: "Live" (success, dot) and "On sale".

Below the stepper, a Callout in the info tone: "Live. Buyers see this version. Changes you make are reviewed by TicketBox before buyers see them."

A warning Callout: "Reviewer note: Please remove the sponsor logo from the poster." with the revision state badge "Changes requested".

Two side-by-side cards with a matching layout: "Live version" (read-only, muted) and "Proposed version" (editable). Each shows Title, Category and genres as chips, Description, Age rating, Refund policy, and a poster thumbnail. Changed fields in the proposed version get a small "Changed" info badge and a left accent bar. Under the proposed poster: "A new poster is part of your pending changes and is shown to buyers only after approval."

Action row: primary "Submit for review", secondary "Preview proposed version", ghost "Discard changes" (opens a confirm dialog). Show the confirm dialog small on the side: title "Discard these changes?", text "The pending changes to "Hoàng Lan Live in Concert 2027" are deleted. Buyers keep seeing the live version.", buttons "Cancel" and danger "Discard changes".

Toast top-right: "Changes saved as a draft. Submit them for review when they are ready."
```

#### 5.18 `add_dates_dialog`: Dialog: Add several dates (1401 chars)

```text
Screen: modal dialog "Add several dates" over the dimmed Event workspace (Schedule step).
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Dialog: 720px wide, white, 16px radius, title "Add several dates", description "Choose several days and one start time. Each day becomes a draft performance that needs its own review."

Left half: an always-visible calendar "Days" for April 2027 with 4 selected days (Fri 2, Sat 3, Fri 9, Sat 10) filled navy, today outlined, prev/next arrows. Below it, removable chips for the chosen days ("Fri, 2 Apr ×" …).

Right half, form fields:
- "Start time": a time input "19:30" and the note "Times are in Asia/Ho Chi Minh (GMT +7)."
- "Copy setup from": searchable select, value "Sat, 14 Mar 2027 · Nhà hát Hòa Bình" (option "Do not copy (schedule only)").
- "Venue space": "Nhà hát Hòa Bình · Main hall".
- "Duration (minutes)": 150.
- "Doors open (minutes before start)": 30.

Footer: secondary "Cancel", primary "Add 4 dates".

Also show a small second state: the error line "Choose at least one day." under an empty calendar.
```

#### 5.19 `venues_duplicate_pricing`: Dialogs: Venues library, Duplicate performance, Apply pricing (2124 chars)

```text
Screen: three dialogs from the Event workspace "More" menu, shown side by side over a dimmed page.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Dialog 1 "Venues" (wide, 880px): text "Edit your venues, add spaces and set the default time zone for new performances." Left: a searchable list of venues (Nhà hát Hòa Bình · TP. Hồ Chí Minh, selected; Nhà hát Lớn Hà Nội · Hà Nội; SECC · TP. Hồ Chí Minh; Cung Thể thao Tiên Sơn · Đà Nẵng). Right, the venue form: Venue name, Address (both locked with the note "Name and address stay fixed while a released or in-review performance uses this venue. City, time zone, capacity hint and spaces can still change."), City, "Default time zone" searchable select, "Capacity hint (optional)" 2,100 with help "Shown in the map editor as a reminder. A map larger than the hint still saves.", primary "Save venue". Section "Spaces": rows "Main hall", "Studio" with "Rename"; input "New space name" + "Add space". Footer link "Add a new venue".

Dialog 2 "Duplicate performance" (520px): text "Creates a draft copy with the same venue space, map, stock pools and ticket types. Times and sale windows move by the same offset." Calendar date-time field "Start of the copy" ("Sat, 21 Mar 2027 · 19:30 (GMT +7)"). Error example: "Choose a start in the future." Footer: "Cancel", primary "Create draft copy".

Dialog 3 "Apply pricing to other dates" (560px): text "Copy the ticket types and prices of Sat, 14 Mar 2027 · 19:30 to other draft dates of this event." A checklist "Draft dates to receive the pricing": Sat 21 Mar (checked), Fri 2 Apr (checked), Sat 3 Apr. A warning Callout: "Ticket types of the chosen dates are replaced. Sale windows move to each date. Only dates with identical stock pools qualify." Footer: "Cancel", primary "Apply pricing".
```

#### 5.20 `sales_control_dialogs`: Dialogs: pause sales and request cancellation or postponement (1748 chars)

```text
Screen: two modal dialogs side by side over a dimmed Event workspace (released performance).
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Dialog 1 "Pause ticket sales" (560px): text "Buyers cannot start new purchases while sales are paused. Platform operators see your reason. Existing holds and orders follow the standard rules." Required textarea "Reason", filled with "Artist schedule change, waiting for confirmation". Footer: "Cancel" and warning-tonal "Pause sales".

Dialog 2 "Request cancellation or postponement" (640px): text "TicketBox operations review your request. Nothing is cancelled or moved until an operator confirms it." Segmented control "What do you need?": Cancel / Postpone (selected). Fields "Proposed start" and "Proposed end" as calendar date-time pickers labelled with the venue time zone ("Sat, 4 Apr 2027 · 19:30 (GMT +7)"). Textarea "Reason". Checkbox "Also pause sales now". An info Callout: "This sends a request only. You will see the decision here." Footer: "Cancel" and primary "Send request".

Below both, a small card showing the outcome state in the Sales controls panel: badge "Requested" (warning), "Proposed start: Sat, 4 Apr 2027 · 19:30", "Pause reason: Artist schedule change…", and a secondary "Withdraw request". A second line shows a decided request: badge "Declined" (danger), "Decision: Venue unavailable on that date".

Toast: "Request sent to TicketBox."
```

#### 5.21 `guests`: Step 5: Guests (guest list import) (2207 chars)

```text
Screen: Event workspace, step 5 Guests, for a released performance. Include a locked variant.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
Event workspace frame: back link "← Your events"; entity header card (poster thumb, H1 "Hoàng Lan Live in Concert 2027", badges, "Preview" button); performance bar (select "Current performance: Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình · Draft", "Add performance", "More" menu); pill Stepper: 1 Event information, 2 Schedule and venue, 3 Tickets and map, 4 Review performance, 5 Guests. Step 5 is current.

Two cards side by side (6/6):
Left "Upload a new list" (small label "Imported by schedule"): a dashed drop zone with a file icon, "Choose CSV file", "Maximum 10 MB"; a selected file chip "khach-moi-vip.csv · 18.4 KB"; primary "Add to queue".
Right "Processing status" (small label "Latest progress"): a batch snapshot with the badge "Partial" (warning), "khach-moi-vip.csv", rows "Total 120 · Imported 116 · Errors 4", started 14:02 and finished 14:03, and the button "View details".

Card "Processing history": filter pills "All statuses" and "All sources (Manual upload, Scheduled)"; a table with File, Source, Status badge (Successful, Partial, Failed, Waiting for the next scheduled run), Rows, Started, Duration ("1 min 12 sec"), and "Details".

Batch detail dialog (small, at the side): a table of guests with Name (Nguyễn Thị Mai), Phone, Category (VIP), Sponsor (Cà Phê Sáng), Notes, Checked in ("19:12 · Cổng VIP" or "—").

Locked variant frame (draft performance): a centred card with a lock icon chip, "Guest import opens after release", "Guest lists belong to a released performance. Once this performance is released you can import its guest list here and check guests in at the door." and a secondary "Go to the release step".

Do not add a manual "Add guest" form or a template download (not available).
```

#### 5.22 `reports_statements`: Reports: Statements (and issue dialog) (2330 chars)

```text
Screen: Reports, Statements view (settlement statements; not invoices or payouts).
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Reports" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
H1 "Reports" with pill tabs Sales, Operations, Reconciliation, Statements (active).

Card "Ready for a statement" with "Ended events and performances. A statement fixes their sales and refunds when issued." and a search pill "Search by name". Table: "Performance or event" ("Hoàng Lan Live in Concert 2027" + muted "Event, 3 performances"; "Saigon Jazz Nights · Fri 20 Feb 2027" + "Performance"); "Ended" date; "Net sales to date" ₫2,940,000,000; "Statement" (badge "Not issued" neutral, or "TBS-2027-000012" mono with "Out of date" warning or "Details changed" info badges); "Actions": primary small "Issue statement" or secondary "Re-issue".

Card "Issued statements" with an "Event" searchable filter. Table: Number (mono "TBS-2027-000009-R2"), Issued, Net sales, Status ("Revision 2" + "Up to date" success, or "Superseded by TBS-2027-000011", or "Out of date: sales or refunds changed after issue"), and download icon buttons "PDF" and "CSV". One row has an inline warning "3 orders not yet reconciled." with the link "Open reconciliation".
Footnote: "Statements record net sales. They are not invoices or payouts."

Confirm dialog at the side, "Issue statement for Hoàng Lan Live in Concert 2027": text "The statement is numbered and cannot be changed. It will print these details. A new revision can replace it later if sales or refunds change." An inset "Details printed on the statement": Legal name "Công ty TNHH Sóng Nhạc Giải Trí", Tax code "0312345678", Billing address "12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh". A variant with a missing tax code shows "Not provided" and a warning: "The legal name or tax code is missing. The statement will print the display name and mark them as not provided." + "Open settings". Buttons "Cancel" and primary "Issue statement".

Toast: "Statement TBS-2027-000012 issued". No payout amounts, bank details or fees.
```

#### 5.23 `reports_reconciliation`: Reports: Reconciliation (1884 chars)

```text
Screen: Reports, Reconciliation view (payment ledger for finance members).
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Reports" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
H1 "Reports" with pill tabs Sales, Operations, Reconciliation (active), Statements.

Card "Payment reconciliation", with secondary "Download CSV" on the right. Filter row: a date-range field ("From date" 1 Mar 2027, "Before date" 8 Mar 2027) opening a two-month calendar popover; "Date basis" segmented control: Payment initiated / Collection verified; a searchable "Concert" select (All concerts); primary "Apply filters". Muted note: "The start date is included and the end date is excluded, in Vietnam time. The CSV uses the applied period, date basis and filters."

Totals row of 5 StatTiles: Transactions 2,418; Paid order sales ₫4,512,000,000; Verified collections ₫4,498,350,000; Awaiting sync 6 (warning tone); Latest snapshot received "8 Mar 2027 · 09:14".

Data table: "Order / transaction" (mono order ref "DH-104582" over a muted transaction id "MOMO-240308-5512", or "No transaction reference"); Concert; "Payment status" badge (Paid success, Waiting for payment neutral, Expired neutral, Failed danger, "Payment collected, order processing pending" warning, "Late payment requires reconciliation" warning); Initiated; Verified; Collected (right-aligned ₫); Recorded refund (₫ or "Not recorded yet"); Snapshot received ("Awaiting sync" badge). 10 rows with MoMo and VNPAY references. Pagination pills.

Empty state example in a small frame: "No transactions match these filters." No fee or commission columns.
```

#### 5.24 `reports_operations`: Reports: Operations (1779 chars)

```text
Screen: Reports, Operations view (publication and sync status per performance; for members who manage events).
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Reports" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.
H1 "Reports" with pill tabs Sales, Operations (active), Reconciliation, Statements. Top-right secondary "← Back to concert" (shown when opened from an event).

Filter card "Operational report": a date-range field "From / To" with a calendar popover (not raw text); a "Status" select (On sale now, Upcoming, Draft, On sale, Sold out, Cancelled, Completed); a searchable "Concert" picker; primary "Apply filters". A context chip "Performance on Sat, 14 Mar 2027 · 19:30 ×" ("Clear performance"). Note: "Upcoming shows cover the next seven days when no dates are entered."

Results card header "Results" and "42 performances". Table:
- Concert (bold title)
- Performance: link "Open performance →" plus muted "Nhà hát Hòa Bình · Main hall"
- Performance time
- Status (On sale, Sold out, Draft…) with a sub-badge "Sales suspended" in warning when paused
- Publication: badges Published, Scheduled, Submitted, Changes requested, Held, Rejected, Missed
- Ticket sync and Check-in sync: badges "Synced" (success), "Awaiting sync" (warning), "No data" (neutral)
8 rows across Hoàng Lan (3 dates), Saigon Jazz Nights, Bolero Chiều Thu, Sóng Đêm Festival (2 days), Rap Underground Tour.
Pagination "Page 1 of 5".

Error frame: Callout "Could not load the operational report." + "Try again".
```

#### 5.25 `dashboard_limited`: Dashboard: new organization and limited permissions (1763 chars)

```text
Screen: Organizer dashboard for a brand-new organization, plus a limited-permission variant beside it (two frames).
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Dashboard" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Frame A, new organization (the member has every permission). H1 "Sóng Nhạc Entertainment", primary "Create concert".
A wide "Get started" card with a progress meter "2 of 5 done" and a checklist of inset rows, each with a check circle, a title, a one-line explanation and a button:
1. "Add your logo and contacts" (done, link "Organization settings")
2. "Add statement details: legal name and tax code" (button "Add details")
3. "Invite your team" (done)
4. "Create your first concert" (primary "Create concert")
5. "Submit a performance for review" (disabled until step 4)
Below: empty sales cards ("No performances are on sale right now.", "No performances in this period.").

Frame B, a member without the "Manage events" permission. H1 "Sóng Nhạc Entertainment". A Callout card with an info icon: title "You can view orders and revenue", text "Creating and editing concerts needs the Manage events permission. Ask a member who manages members to add it." Button "See who manages members" (secondary). Below it, only the sales strip ("Tickets sold", Today and Last 7 days, ticket counts and net amounts) and the tool links "View financial reports" and "Orders and tickets".

Copy is direct and names the missing permission. No fake data, fees or payouts.
```

#### 5.26 `events_directory_empty`: Events directory: first run, filtered empty, error (1309 chars)

```text
Screen: three small state frames of the Events directory (stack them vertically, each 1440 wide but short).
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Frame 1, first concert: header "Your events" + primary "Create concert". Instead of the table, a centred EmptyState card with a calendar-plus illustration icon in an accent chip, title "No concerts yet", text "Create a concert to start planning its schedule and tickets.", a primary button "Create concert" and three small steps underneath: "1 Event information · 2 Schedule and venue · 3 Tickets and map · 4 Review".

Frame 2, filtered empty: filter bar with search "jazz" and chip "Status: Cancelled". Table card with the header row and an inline empty row: "No concerts match these filters." + secondary "Clear filters".

Frame 3, load error: a Callout in the danger tone inside the table card: "Could not load your events." + secondary "Refresh".

Keep the shell, header and filter bar identical across frames.
```

#### 5.27 `access_states`: Access states and support banner (1770 chars)

```text
Screen: a sheet of access and permission states for the Organizer workspace (4 frames, 1440 wide, short).
Design system: TicketBox Organizer (white page, white bordered cards, navy #48496B primary pills, Mulish headings, Radio Canada body at 14px or larger).

Frame 1, no organization (centred auth card on a light page, TicketBox logo on top): title "No active organization". Text: "Your account isn’t a member of an organizer team yet." Muted line: "Already invited? Open the link in your invitation email. To become an organizer, ask TicketBox for a partner link." Actions: primary "Check again" (reloads memberships) and secondary "Log out".

Frame 2, permission missing inside the workspace (shell with the top bar, "Orders" active): a centred EmptyState card with a lock icon in an accent chip: title "Orders need the View orders and revenue permission", text "The selected organization has not granted access to this section. Ask a member who manages members to add it." Actions: secondary "Back to organization overview"; if the user has another organization with access, pills "Switch to Hội An Lantern Events".

Frame 3, event access (Events active): title "Event access required", text "Choose an organization where you can manage events and edit seating and ticket types.", a row of organization buttons ("Sóng Nhạc Entertainment", "Hội An Lantern Events").

Frame 4, support session (admin acting for an organization): the normal dashboard top bar, then a full-width status banner directly below it in the info tone: shield icon, bold "Acting for Sóng Nhạc Entertainment as TicketBox support", and a right-aligned link "← Back to admin". The account chip reads "Lê Quang Admin · Admin".

Copy names the missing permission and offers the allowed next action.
```

#### 5.28 `legacy_summary`: Legacy concert summary (read-only) (1412 chars)

```text
Screen: read-only summary of a concert created before the event workspace.
Shell: TicketBox Organizer design system; white top bar with pill nav (Dashboard, Events, Orders, Refunds, Reports, More), "Events" active in navy #48496B, org switcher "Sóng Nhạc Entertainment", account "Nguyễn Minh Anh". White page, white cards (1px #D3D9E3 border, soft shadow, 16px radius), Mulish headings, Radio Canada body ≥14px, pill buttons. 1440px, full width beside the nav.

Back link "← Your events". Entity header card: poster thumbnail, H1 "Đêm nhạc Mùa Thu Hà Nội 2026", neutral badge "Read only".

Info Callout: title "Concert summary", text "This concert was created before the new event workspace. You can follow its guests, orders and reports here. TicketBox support makes changes to it."

Card with a description list: Status ("Completed"), Starts ("Sat, 18 Oct 2026 · 20:00"), Venue ("Nhà hát Lớn Hà Nội"), Ticket sales ("Closed"). Action pills: "Preview", "Report", "Orders".

Card "Ticket types": table Ticket, Price, Available (VIP ₫2,500,000 · 0; Standard ₫1,200,000 · 14; Balcony ₫800,000 · 32). Empty variant text: "No ticket types are set up."

Card "Request a change": "To change "Đêm nhạc Mùa Thu Hà Nội 2026", ask TicketBox support. Tell them which concert and what you would like to change." Secondary "Contact TicketBox support".

Card "Guests": the guest import panel (upload CSV, latest batch status).
```

### 5.3 Mobile (390 px) prompts

Organizers use phones for four tasks: checking today's sales and what needs attention, watching check-in at the venue, deciding refund requests, and looking up an order at the box office. The authoring screens (map editor, ticket setup, wizard) stay desktop-first. Mark them "best on a larger screen" on phones instead of mocking them at 390. Paste 5.0 first, then add: "Mobile variant: 390 px wide, drawer navigation, single column, 44 px touch targets, sticky bottom action bar where there is a primary action."

#### M1 `m_dashboard`: Mobile dashboard (957 chars)

```text
Screen: Organizer dashboard on a phone. Mobile 390x844, TicketBox Organizer design system (white page, white bordered cards, navy #48496B pill buttons, Mulish headings, Radio Canada body at 14px or larger, 44px touch targets). Top bar: menu button (opens a drawer with Dashboard, Events, Orders, Refunds, Reports, then More: Members, Settings), the TicketBox mark, an organization switcher chip "Sóng Nhạc…", and an avatar.
Stacked: H1 "Sóng Nhạc Entertainment", "Updated 14:05 (ICT)", full-width primary "Create concert". A horizontally scrollable row of compact KPI cards: Net sales today ₫182,400,000; Tickets today 214; Refund requests waiting 3. Card "Needs your attention" (Changes requested 2, Refund requests 3) with chevron rows. Card "Tonight": "Hoàng Lan Live in Concert 2027 · 19:30 · Nhà hát Hòa Bình", "1,148 of 1,776 checked in" with a meter, and a "Open check-in" button. Card "On sale now", 3 rows with sell-through bars. No fees or deltas.
```

#### M2 `m_checkin`: Mobile live check-in (1093 chars)

```text
Screen: live check-in for tonight's performance on a phone, for an organizer standing at the venue. Mobile 390x844, TicketBox Organizer design system (white page, white bordered cards, navy #48496B pill buttons, Mulish headings, Radio Canada body at 14px or larger, 44px touch targets). Top bar: menu button (opens a drawer with Dashboard, Events, Orders, Refunds, Reports, then More: Members, Settings), the TicketBox mark, an organization switcher chip "Sóng Nhạc…", and an avatar.
Back link "← Hoàng Lan Live in Concert 2027", sub-line "Sat, 14 Mar 2027 · 19:30 · Nhà hát Hòa Bình". Card "Check-in": "Updated 19:42" and a Refresh button; a big number "1,148 / 1,776" with "valid tickets admitted" and a meter; 2x2 StatTiles: Online 1,102, Offline 46, Guests 38 of 60, Gates 3. "Admissions per gate" bars (Cổng A 512, Cổng B 438, Cổng VIP 198). "Recent admissions" as a list of cards (time, gate, ticket type, staff). Card "Sales controls": warning-tonal "Pause sales" and the muted note "Sales controls close when doors open." Stale variant: warning badge "Not current. Last updated 19:20."
```

#### M3 `m_refunds`: Mobile refund requests (839 chars)

```text
Screen: Refund requests on a phone. Mobile 390x844, TicketBox Organizer design system (white page, white bordered cards, navy #48496B pill buttons, Mulish headings, Radio Canada body at 14px or larger, 44px touch targets). Top bar: menu button (opens a drawer with Dashboard, Events, Orders, Refunds, Reports, then More: Members, Settings), the TicketBox mark, an organization switcher chip "Sóng Nhạc…", and an avatar.
H1 "Refund requests", chips Waiting 3 / Approved / All. Each request is a card: event title, mono "DH-104582", amount ₫7,000,000, requested "2 days ago", the reason (3 lines max), and two full-width buttons "Approve" (primary) and "Decline" (danger tonal). Decline opens a bottom sheet: "Note for the buyer (required)" textarea, "Send decline" and "Cancel". Toast at the top: "Request declined. The buyer was notified."
```

#### M4 `m_orders`: Mobile order lookup (906 chars)

```text
Screen: order lookup on a phone, for support at the box office. Mobile 390x844, TicketBox Organizer design system (white page, white bordered cards, navy #48496B pill buttons, Mulish headings, Radio Canada body at 14px or larger, 44px touch targets). Top bar: menu button (opens a drawer with Dashboard, Events, Orders, Refunds, Reports, then More: Members, Settings), the TicketBox mark, an organization switcher chip "Sóng Nhạc…", and an avatar.
H1 "Orders and tickets". A segmented "Search by": Order reference / Buyer email / Transaction ID, a full-width search field and a "Search" button. Results as cards: mono "DH-104582", event title, status badge "Paid", total ₫7,000,000, created "7 Mar · 21:14". Tapping opens a full-screen sheet: facts (Reference, Status, Total, Created), items (VIP Package × 2), tickets (2 refs, status Valid), payment (MoMo, Paid, verified 21:15) and email delivery (Sent).
```

---

## 6. Decisions and gaps for the product owner

1. **Navigation**: move Organizer to `AppShell`, like Admin. Pills: Dashboard, Events (changes-requested count), Orders, Refunds (waiting count), Reports. Members is promoted and Settings goes in More. The organization switcher becomes a top-bar utility. Drop the second "Concert" sidebar and put the steps and performance switcher in the event page.
2. **Two status badges** (lifecycle + sales) in the events directory. The API already returns both; the page shows one text status today.
3. **No KPI deltas, no fees**: organizer sales have no previous-period comparison (admin-only), and TicketBox has no fee or commission concept. Keep both out of the mockups.
4. **Already built** (the product feedback is satisfied, restyle only): calendar and time pickers with venue time zone and DST checks, multi-date add, duplicate, apply pricing, venue library, starter and template maps, seat generator, CSV/SVG/background import, an accessible zone and row list, seat-to-ticket-type assignment, pause/resume and cancel/postpone requests, statements.
5. **Still native and dated**: report period pickers (`input type=date` / `datetime-local` in Sales, Operations and Reconciliation), the hand-built `TrendChart`, and `window.confirm` unsaved-change prompts. Replace them with `DateRangePopover`, `BarChart` and `ConfirmDialog`.
6. **Access states don't name the grant**: `RequireOrganizationGrant` says only "not granted access", and the no-membership screen offers only Log out. The mockups name the permission and give a next action. `/partner/apply` needs a private token, so it can't be a plain button.
7. **New library patterns needed first** (per DESIGN.md): selectable option/radio cards (selling model, map starters, release choice) and a setup checklist card. Add them to `components/ui` and `/admin/design-system` before building pages.
8. **No API** (left out of the mockups, or flagged as follow-ups):
   - organizer order/attendee CSV export
   - duplicate whole event
   - per-event sold/capacity in the directory
   - manual single-guest add and a guest CSV template
   - organizer notifications
   - member deactivate (admin-only)
   - prices in non-VND currencies
   - payouts (excluded by decision)
9. **Currency**: ticket prices are stored and entered in VND only. Reports can display USD at the platform rate (approximate). Format every amount with the currency of the value (`formatMoney`); never hard-code `$`.
10. **Open verification**: large-map performance, the screen-reader pass and the Compose walkthroughs are still open tasks in `seating-and-ticket-authoring-polish` (6.1–6.4), `guided-scheduling-and-multi-date` (4.1), `event-classification` (6.3) and `organizer-settings-and-statements` (6.2). Mockups should not imply those are signed off. `OrganizerRevenuePage.tsx` is unrouted dead code.
