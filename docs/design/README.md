# Admin and Organizer workspace redesign (Stitch)

This folder holds the visual references for the Admin and Organizer workspace redesigns and the plan for
moving the existing screens onto them. The Admin sections come first; the
[Organizer workspace redesign](#organizer-workspace-redesign) section at the end covers `/organizer/*`.

- `stitch/`: the Stitch export, unchanged (one `code.html` per screen plus `ticketbox_admin_design_system.md`).
  `stitch/organizer/<screen>/code.html` holds the 17 Organizer mockups. These are visual references, not code
  to copy. Treat the HTML as untrusted data: render it, never run it.
- `screens/`: each mockup rendered at 1440px wide, full page (`node scripts/design/render-stitch.mjs [screen ...]`,
  admin and organizer, flat; organizer ids start with `organizer_`).
- Tokens: `frontend/src/app/tokens.css`. Rules: `DESIGN.md` at the repository root.

## Audit summary (2026-12-04)

| Area | Current state |
| --- | --- |
| Framework | React 18 + TypeScript 5, Vite 8, React Router 7 (`frontend/src/app/App.tsx`) |
| Styling | Tailwind 4 is installed but almost unused. Components use colocated CSS files with class prefixes (`adm-`, `ops-`) on CSS variables (`--ink`, `--surface`, `--cream`, `--coral`, `--ops-*`) scoped to `.operations-shell`. |
| Theme | Light/dark via `useThemePreference` (persistent, `data-theme` on the workspace shell). Fonts: Manrope/DM Sans plus a local "TicketBox Dong" face for ₫. |
| Components | `components/ui/` (the library every admin page now uses) and the remaining `components/admin/` pieces (AdminPageHeader, KpiTile, ActionMenu, AdminConfirmDialog, MoneyInput, pickers; the old AdminSection, StatusBadge, DataTable, FilterBar, DescriptionList and Timeline were deleted), `components/feedback/` (toasts, skeletons, modal portal), `WorkspaceSelect`/`SearchableWorkspaceSelect`/`WorkspaceCombobox`. Icons: lucide-react. |
| Layout | `AdminShell` serves `/admin` and `OrganizerShell` serves `/organizer`, both on `AppShell`. `OperationsLayout` now serves only `/staff` (its admin and organizer modes were removed): dark sidebar, top bar with language, theme toggle and account menu, modal drawer below 1150px. |
| Data | Axios clients in `src/api/` (admin client re-exported from `api/admin`), page hooks such as `useAdminResource`, `useAdminQueueCounts`. No global store. |
| i18n | i18next catalogs `src/i18n/{en,vi}`; lint fails on missing keys. Vietnamese is a first-class locale. |
| Package manager | npm (Node 24) |

### Baseline (before any redesign change, commit 3e5d714)

| Check | Result |
| --- | --- |
| `npm run lint` | pass (eslint, prettier, 3945 message keys in 2 languages) |
| `npm test` | pass: 111 files, 548 tests |
| `npm run build` | pass; existing warning: chunks larger than 500 kB (`index`, `client`) |

### Reference rendering notes

- All three fonts load (Mulish, Radio Canada Big, Spline Sans Mono, plus Material Symbols).
- **Every image fails**: posters and avatars point at private `lh3.google.com` Stitch assets that redirect to a
  Google login (`ERR_BLOCKED_BY_ORB`). The PNGs show broken-image alt text in thumbnails and the avatar.
- The dashboard mockup ships with its "More" menu open, so the render shows it open.

## Old to new mapping

| Mockup | Existing route / page | Reference | Shared components | Migration notes |
| --- | --- | --- | --- | --- |
| admin_dashboard_bento | `/admin` AdminOverviewPage (+ `dashboard/*`, NeedsActionBoard) | [png](screens/admin_dashboard_bento.png) | AppShell, KpiCard, Card, ListItem, SegmentedControl, BarChart, MeterBar, Badge | Existing: needs-action queues with oldest age, 4 KPIs with period delta (net sales, tickets, orders, **refunds**: mockup shows 3), trend, top events, sell-through, payment health per provider, period switch, Create event. Mockup adds a "Ticket sales over time" split by ticket tier (VIP/GA/Early bird): **no API breaks sales down by tier**. The "Top events / sales summary" card maps to the top-events breakdown. |
| events_directory | `/admin/events` AdminEventsPage | [png](screens/events_directory.png) | PageHeader, FilterBar, DataTable, Badge, Thumbnail, Pagination | Same columns. Human event codes (`EVT-4092`) don't exist (IDs are UUIDs): show a short ID or omit. Filters exist (search, lifecycle, sales, organization); lifecycle/sales filter in the browser over up to 500 rows. Keep the empty and filtered-empty states. |
| event_workspace | `/admin/events/:eventId` AdminEventWorkspacePage | [png](screens/event_workspace.png) | PageHeader (entity variant), Tabs, Card, DescriptionList, DataTable, Badge | Existing tabs: Overview, Sales, Orders, Reviews (performances live in Overview). Mockup adds a Performances tab: fine. Mockup facts **without backing data**: Visibility, Waiting room cap, Gate check-in mode. "Edit in organizer workspace (as support)" and "View report" match existing actions. |
| create_event | `/admin/events/new` AdminCreateEventPage | [png](screens/create_event.png) | PageHeader, Stepper, Card, Field, Select, DataTable | **Conflict**: the mockup is a full inline 4-step admin form. The accepted decision is that admins pick an organization and continue in the organizer wizard under support access (no second admin editor). Proposal: restyle the org picker step with this layout and keep the hand-off; the stepper pattern informs the organizer wizard later. |
| live_operations | `/admin/performance-operations` PerformanceOperationsPage (directory + detail) | [png](screens/live_operations.png) | PageHeader, DataTable, Button (tonal), Badge, Callout/ImpactPreview, StatTile | Existing: search, time-window and sales filters, per-row menu (pause/resume, postpone, cancel, orders), detail view with Complete and Resume, disruption forms, confirmation. Mockup shows inline action buttons and an inline impact preview. Impact metrics "active waiting-room users" and "pending unpaid checkouts" need checking against `PerformanceImpact`; keep confirmation dialogs. |
| review_queue | `/admin/event-review` AdminPublicationQueuePage | [png](screens/review_queue.png) | PageHeader, SegmentedControl, QueueTabs (counts), Card, DescriptionList, DataTable, Button | Same model (releases, content changes, schedule requests; waiting/history; one item at a time). Existing **Hold** decision and the history state filter must stay; the content-change before/after and schedule-request layouts have no mockup (compose from Card + DescriptionList). |
| orders_directory | `/admin/orders` AdminOrderList | [png](screens/orders_directory.png) | PageHeader, FilterBar, DataTable, Badge, Pagination | Existing filters also include date range and event/performance picker: keep. **No backing**: phone-number search, "Export orders CSV" (no orders export API). Buyer name/email per row needs checking against the order page API. |
| order_detail | `/admin/orders/:id` AdminOrderPage | [png](screens/order_detail.png) | PageHeader (entity), Card, DataTable, DescriptionList, Timeline, CopyableId, Button | Existing: summary, items, tickets, payment and refund cases, email delivery with retry, audit and order timelines, refund decisions (approve / confirm provider refund / abort, four-eyes). **No backing**: "Resend tickets" (follow-up API), "Refund order" (admin-initiated refunds are a follow-up; today admins decide refund cases), "Void ticket", email "Opened" tracking. |
| support_cases | `/admin/support` → `/admin/orders?support=…` OrderSupportQueue | [png](screens/support_cases.png) | PageHeader, QueueTabs, DataTable, Badge, Button | Existing kinds: Unknown payment, Paid without tickets, Pending refund, Failed email; mockup kinds: Unknown payment, Email bounce, Ticket mismatch. Map mockup labels onto existing kinds and keep Pending refund. Keep the Retry action next to "Inspect order". |
| refund_requests | `/admin/refund-requests` AdminRefundRequestsPage | [png](screens/refund_requests.png) | PageHeader, SegmentedControl, DataTable, Button, ConfirmDialog | Existing tabs Waiting / Approved / All plus "waiting longer than" filter and escalation copy; mockup has Pending / Processed. Decline needs a note (dialog). Buyer name and provider columns need checking against the API. |
| reports | `/admin/reports` OperationsReportsPage (Sales / Operations / Reconciliation) | [png](screens/reports.png) | PageHeader, SegmentedControl, KpiCard, BarChart, ListItem, DataTable | **Conflict**: "Platform net revenue (8%)", "Platform fee" column and net payout after commission contradict the accepted no-fee decision (no TicketBox fee/commission figures). **No backing**: "Schedule digest", provider settlement (T+1) cards, payout batches and settlement status. Existing views, filters (date range, organization, event, basis) and exports must stay. |
| organizations | `/admin/organizations` AdminOrganizationsPage (+ Applications tab) | [png](screens/organizations.png) | PageHeader, DataTable, Badge, ActionMenu | **Conflict**: "Fee tier" (no-fee decision). **No backing**: KYC and payout status. 30d GMV maps to net sales from org stats. "Onboard organization" maps to the existing partner-link flow. Keep the Applications tab and row actions. |
| users | `/admin/users` AdminUsersPage | [png](screens/users.png) | PageHeader, FilterBar, DataTable, Badge, ActionMenu | **No backing**: "Invite admin", "Last active", per-user organization column; mockup roles (Platform Admin, Moderator, Organizer Owner) differ from real roles (ADMIN, ORGANIZER, STAFF, AUDIENCE). Mockup drops the filters and the change-role / lock actions: keep them. |
| settings | `/admin/settings` AdminSettingsPage (Business / System status) | [png](screens/settings.png) | PageHeader, Card, Field, Badge | **Conflict**: "Default platform fee". **No backing**: payment gateway toggles (provider enablement is deployment config; the System status tab shows it read-only). Existing business setting groups, exchange-rate panel, "last changed by" and status tab must stay. |
| (no mockup) | `/admin/organizations/:id` AdminOrganizationDetailPage | closest: event_workspace | PageHeader (entity), KpiCard, Tabs, Card, DataTable, DescriptionList | Compose from the event workspace pattern. |
| (no mockup) | `/admin/notifications` AdminNotificationsPage | closest: orders_directory | PageHeader, FilterBar, DataTable (selectable), ConfirmDialog | Needs a selectable-row table and a bulk action bar. |
| (no mockup) | `/organizer/*`, `/staff/*` | closest by page type | all | `/organizer/*` migrated (see Organizer migration status); `/staff/*` is out of scope and keeps `OperationsLayout`. |

## Conflicts and open questions

1. **Platform fee / commission** appears on Reports, Organizations and Settings. The accepted decision is no TicketBox fee figures. Recommendation: drop them; reports show gross, refunds and net by organization, event and provider.
2. **Currency**: mockups use `$`; the product uses VND (₫) with an optional display currency. Use the existing money formatters and the dong font face.
3. **Navigation model**: the accepted Admin decision (2026-11-29) was a flat sidebar; the mockups use a top pill bar (Dashboard, Events, Reviews, Live ops, Orders, Support, More → Refund requests, Reports, Organizations, Users, Notifications, Settings). The spec text still describes a 248px sidebar. The item set matches today's groups exactly. Recommendation: follow the mockups.
4. **No mobile navigation** in the mockups (`hidden lg:flex` with no replacement). Recommendation: a slide-over drawer listing the same items below 1024px, reusing today's drawer behaviour.
5. **Fonts**: Radio Canada Big and Spline Sans Mono have **no Vietnamese subset**, so Vietnamese text would mix fonts glyph by glyph. Implemented: body uses **Radio Canada** (same family, has Vietnamese); headings use Mulish (has Vietnamese); Spline Sans Mono stays for codes, IDs and digits only.
6. **Type scale vs readability rule**: the mockups use 14px body and 12-13px labels; `frontend/DESIGN_SYSTEM.md` currently requires a 16px base with 15px table cells (product-owner readability feedback). Needs a decision; recommendation: follow the Stitch scale and check contrast in both themes.
7. **Dark theme**: mockups are light only; the spec defines a dark palette and the project requires a persistent dark theme. Implemented both; success/warning dark values are derived (the spec gives them for light only).
8. **Icons**: mockups use Material Symbols; the project uses lucide-react. Keep lucide (no new icon library) and map icons by meaning.
9. **Organizer and staff workspaces** have no mockups and share the shell today. Recommendation: move `/admin` to the new shell first; adopt tokens and `ui/` components in organizer/staff later, page type by page type.
10. Features shown without backing data (listed per row above) are not built in the redesign; they render only once an API exists, and each becomes its own change if wanted.
11. `frontend/DESIGN_SYSTEM.md` and `frontend/AGENTS.md` ("do not change the visual theme") conflict with the redesign. Step 7 points them at `DESIGN.md`.
12. The spec refers to `components/*.html` sticker sheets that are not in the export.

## Tokens

Implemented in `frontend/src/app/tokens.css` (imported by `app.css`):

- `--tb-*` CSS variables for light (`:root`, `[data-theme='light']`) and dark (`[data-theme='dark']`): roles
  (primary, secondary, tertiary, error, success, warning and their containers), surfaces (canvas, lowest/low/
  container/high), outlines, inverse, chart colours, shadows.
- Derived tokens: translucent fills (`--tb-fill-faint|subtle|muted|strong`, header bg, selected bg), primary
  gradient, hover/pressed/focus/disabled states, status tones (`--tb-tone-{success,warning,danger,info,neutral}-{bg,fg}`),
  type families, radius, spacing, layout widths, control heights, motion.
- A Tailwind 4 `@theme inline` block exposing them as utilities (`bg-surface-container-lowest`, `text-headline-lg`,
  `rounded-lg`, `shadow-card`, `p-gutter-lg`, `font-display` ...).
- A legacy bridge: inside `.tb-shell`, the old `--ink/--surface/--cream/--coral/--ops-*` variables point at the new
  tokens, so not-yet-migrated pages rendered in the new shell adopt the palette.
- Old pages are unchanged: two old CSS rules that read `--color-primary`/`--color-warning` with a fallback now pin
  their fallback value.

## Component plan (step 5, for approval)

### Recurring patterns found

Top pill navigation shell, pill nav item with count, "More" popover menu, round icon button, account chip;
page header (title + description + actions, optional back link, entity variant with thumbnail and badges,
narrow centred variant for forms and queues); white card (16px radius, hairline, card shadow) with title row
and "see details" link; inset sub-card (surface-container-low); KPI card (icon tile, label, value, delta); stat
tile (label + large value, used in impact preview and gross volume); status badge (pill, tone, optional dot);
count badge; segmented control (period switch, Pending/Processed, Waiting/History); pill tabs with counts
(Releases 8, All open 6); in-card tabs (event workspace); filter bar card (pill search + select pills); data
table (low-tint header, hairline rows, mono IDs, right-aligned numbers, pagination pills); list item rows
(needs action, provider reconciliation, sell-through with thumbnail); meter bars (sold %, stacked provider
health, dot meter); bar and line charts; buttons (primary gradient, secondary/outline, tonal danger, tonal
warning, ghost/link, icon-left); form fields (label above, 36px rounded inputs, select with chevron, textarea);
stepper; callout panel with warning icon and confirm/dismiss; description list; timeline with mono times;
popover menu; dialog.

### Strategy (recommended)

Build a new `frontend/src/components/ui/` library on the tokens, with colocated CSS (the project's convention),
and keep the current `components/admin/*` untouched until pages migrate. Organizer and staff pages share the
admin components today, so restyling those in place would change screens that have no mockup and mix two
palettes. As each Admin page migrates it switches imports to `ui/`; when the last user of an old component is
gone, that component and its CSS are deleted. Logic worth keeping (DataTable's card layout and sticky header,
FilterBar debounce and chips, ActionMenu portal/keyboard handling, dialog focus handling) is moved, not rewritten.

Alternative: restyle `components/admin/*` in place. Fewer files, but organizer and staff screens change at once.

### Inventory

| Component (`components/ui/`) | Key props | Existing counterpart | Decision |
| --- | --- | --- | --- |
| `AppShell` | `navigation: NavItem[]`, `moreNavigation`, `counts`, `brandLabel`, children (Outlet) | OperationsLayout (admin part) | **Replace** for `/admin` only (later step); keeps queue counts, language, theme toggle, account menu, logout, skip link, route boundary, mobile drawer |
| `NavPill` / `NavMenu` | `to`, `icon`, `label`, `count?`, `countTone?`, `active` / `items`, `label` | sidebar nav items | Replace |
| `IconButton` | `icon`, `label` (required, aria), `variant: 'outline' \| 'ghost'`, `size` | ad hoc | New |
| `Button` | `variant: 'primary' \| 'secondary' \| 'danger' \| 'warning' \| 'ghost'`, `size: 'md' \| 'sm'`, `icon?`, `loading?`, `to?` (renders Link) | per-page button classes | New (pages switch as they migrate) |
| `Badge` | `tone: BadgeTone`, `dot?`, children; `LifecycleBadge`, `SalesBadge` | StatusBadge (+ statusTones) | **Restyle** (same API and tone map, moved) |
| `CountBadge` | `count`, `tone`, `max=99` | operations-nav-count | New |
| `PageHeader` | `title`, `description?`, `actions?`, `back?: {to,label}`, `media?`, `badges?`, `meta?`, `width?: 'full' \| 'narrow'` | AdminPageHeader | Restyle + extend (entity variant) |
| `Card` | `title?`, `description?`, `action?`, `inset?`, `padding?: 'md' \| 'none'`, `as?` | AdminSection | Restyle |
| `KpiCard` | `label`, `value`, `delta?`, `icon?`, `hint?` | KpiTile | Restyle (keeps delta logic) |
| `StatTile` | `label`, `value`, `tone?`, `meta?` | none | New |
| `SegmentedControl` | `options: {value,label,count?}[]`, `value`, `onChange`, `label` (radiogroup or tablist) | PlatformTabs, ops-segmented, per-page period switchers | **Replace** (one component) |
| `QueueTabs` | same as SegmentedControl with counts, chip style | review/support tab rows | Variant of SegmentedControl |
| `FilterBar` | unchanged API (`search`, children, `chips`, `onClearAll`) | FilterBar | Restyle (move logic) |
| `Select` | WorkspaceSelect API | WorkspaceSelect / SearchableWorkspaceSelect / WorkspaceCombobox | **Reuse**: restyle through tokens inside `.tb-shell` (35 users; no API change) |
| `DataTable` | unchanged API + `column.mono?`, `column.numeric?`, `selectable?` | DataTable | Restyle (move logic); add selection for Notifications |
| `Pagination` | `page`, `size`, `total`, `onPageChange` | inside DataTable | Extract |
| `ListItem` | `media?` (icon tile or thumbnail), `title`, `meta?`, `trailing?`, `to?` | NeedsActionBoard rows, ad hoc lists | New |
| `Thumbnail` | `src?`, `alt`, `fallback` (initials) | RemoteImage | Reuse RemoteImage inside |
| `MeterBar` | `value`, `max`, `tone?` / `segments: {value,tone}[]` | SoldBar | Restyle + stacked variant |
| `BarChart` / `TrendChart` | existing TrendChart props | features/reporting/TrendChart | Restyle via chart tokens; grouped bars for reports |
| `DescriptionList` | unchanged | DescriptionList | Restyle |
| `Timeline` | unchanged | Timeline | Restyle (mono time column) |
| `Field`, `TextInput`, `TextArea` | `label`, `hint?`, `error?`, control props | ad hoc form markup, MoneyInput | New; MoneyInput restyled on top |
| `Stepper` | `steps: {label}[]`, `current`, `onSelect?` | organizer wizard steps | New |
| `Callout` | `tone`, `title`, `description?`, `actions?`, children | inline notices, PerformanceImpact frame | New |
| `Menu` | ActionMenu API | ActionMenu | Restyle (move logic); also drives NavMenu |
| `Dialog` / `ConfirmDialog` | AdminConfirmDialog API | AdminConfirmDialog, ModalPortal | Restyle (move logic) |
| `EmptyState` | `title`, `description?`, `action?` | ops-empty, per-page empty markup | New |
| `CopyableId` / `Mono` | existing | orders/CopyableId | Restyle, move to ui |
| Toasts, Skeleton | existing | components/feedback | Restyle through tokens |
| `AdminResourceState`, `QueueState`, `ReviewCard` | existing | pages/admin | Keep in pages; rebuild on ui primitives when their page migrates |
| `adm-*` CSS (`admin-ui.css`), admin parts of `operations.css`, per-page admin CSS | | | **Delete** after the last admin page migrates (organizer/staff selectors stay) |

### Foundation deliverables (step 6, after approval)

1. `components/ui/` primitives above (shell pieces included), each with a unit test for its ARIA contract.
2. `AppShell` wired with real navigation and counts, mounted only on the design-system route for now.
3. `/admin/design-system` (admin-only) rendering every token (colour swatches in both themes, type scale, radius,
   shadows, spacing) and every component state, inside `AppShell`.
4. No page migrations; `OperationsLayout` keeps serving all existing routes.

## Admin migration status

Complete: every `/admin` route renders under `AdminShell`, and `OperationsLayout` no longer has an admin mode.
The retired legacy pieces are `adm-*` rules in `admin-ui.css`, admin-only rules in `operations.css`, the old
`components/admin/` section, table, filter, badge, description-list and timeline components, and their
orphaned strings and colour baseline entries.

Still pending: some admin sub-views (event workspace tabs, organization detail, live operations, review
queue cards) are mounted in the new shell but still use legacy `pages/admin` CSS (`adminDashboardEvents.css`,
`adminLiveOps.css`, `adminReview.css`, `adminDirectory.css`) and `KpiTile`/`admin-ui.css`. Rebuild them on
`components/ui` to retire those files. The shared pieces the Organizer pages also use now live in `features/workspace`, `features/orders` and `components/ui/settings.css`. Staff pages are not redesigned.

## Organizer workspace redesign

The Organizer workspace (`/organizer/*`) moves onto the Admin design system: `AppShell`, `components/ui`,
`tokens.css` and `DESIGN.md`. Scope approved by the product owner on 2026-12-05; the change is
`openspec/changes/organizer-workspace-redesign`. Mockups are in `stitch/organizer/`, renders in `screens/organizer_*.png`.

Mockups invent data. They are never copied as-is: only layout, hierarchy and component usage are references.
Real fields, copy and behaviour come from the screens that exist today.

### Mapping

Status: every screen below is migrated (all of `/organizer/*` renders under `OrganizerShell` and `components/ui`). The notes keep the original mapping decisions and conflicts.

| Mockup | Route / page | Reference | Shared components | Migration notes |
| --- | --- | --- | --- | --- |
| organizer_dashboard | `/organizer` OrganizerOverviewPage (+ `features/reporting/OverviewSales`) | [png](screens/organizer_dashboard.png) | AppShell, PageHeader, KpiCard, Card, ListItem, MeterBar, DataTable, Badge, SetupChecklist (new) | Real: net/gross sales and tickets for Today and Last 7 days (money only with FINANCE), on-sale performances with sell-through, next seven days with check-in progress, in-preparation and changes-requested drafts, refund requests waiting (refund list `totalElements`), organization tools. The mockup's "Needs your attention" maps to a **Needs attention** panel built from existing data. **Invented**: "Across 4 active concerts", the "Recent activity" feed (no activity API; the mockup itself shows it failing), and any change-vs-previous-period delta on KPIs unless `compare=previous` ships (PR3). Without FINANCE, omit money tiles; never show 0. Keep per-section loading, error with "Try again" and forbidden states. |
| organizer_events_directory_empty | `/organizer/events` ConcertDirectoryPage, first-run empty | [png](screens/organizer_events_directory_empty.png) | PageHeader, EmptyState, Button | Same copy as today ("No concerts yet"). "Add a saved venue first" has no standalone venues page (venues are managed inside the event workspace): drop it or link to the create step. The populated list has no mockup (see below). |
| organizer_create_concert_step_1 | `/organizer/events/new` NewPerformanceEventPage, step Event information | [png](screens/organizer_create_concert_step_1.png) | PageHeader, Stepper, Card, Field, Select, ConfirmDialog | Fields match today (title, classification with up to 3 extra genres, description, EN/VI translations, biography with PDF draft, age rating, refund policy, poster focal point). Mockup category list (Concerts, Festivals, Theatre & Arts) is shortened: use the real fixed list. The unsaved-change prompt becomes `ConfirmDialog`, not `window.confirm`. |
| organizer_schedule_venue_step_2 | event workspace, step Schedule and venue (`PerformanceScheduleForm`) | [png](screens/organizer_schedule_venue_step_2.png) | Stepper, Card, DateTimePicker, Select, Callout, Button | Already built (calendar and time picker, venue time zone and DST checks, shortcuts); restyle only. Keep every validation message. The mockup's "Asia/Ho Chi Minh (GMT +7)" label is the venue zone shown beside the value. |
| organizer_ticket_setup_choice | event workspace, step Tickets and map, ticket setup choice | [png](screens/organizer_ticket_setup_choice.png) | OptionCard (new), Card, Button | **Conflict**: the mockup offers two choices (reserved seating with a map, ticket tiers without a map). The product has four selling models: General admission, Admission by zone, Reserved seats, Zones and reserved seats. Use four OptionCards. "Tiers" wording becomes "ticket types". |
| organizer_map_starter | event workspace, map starter (`PerformanceLayoutStarter`) | [png](screens/organizer_map_starter.png) | OptionCard, Card, Button | Real: saved venue-space templates, three starter layouts with size inputs (Standing floor + seated stands, Numbered theatre, Arena), General admission without a map, Blank canvas. Mockup template cards ("Intimate Orchestra Hall", "Arena Bowl 360°", seat counts, "Matched to venue") are invented; seat and standing totals are computed from the inputs. One 10px label in the mockup: use 14px. |
| organizer_seat_map_editor | event workspace, map editor (`PerformanceLayoutEditor`, `PerformanceMapCanvas`) | [png](screens/organizer_seat_map_editor.png) | Card, Button, IconButton, SegmentedControl, Field | Chrome only; the canvas, tool set (zones, sections, stage, walkway, rectangle/polygon/arc, generators, undo, snap, import) and accessible zone list stay. The mockup's "Row curve" presets and "Include 8 wheelchair-accessible seats" are not real controls (real: bend the row, accessible seat per seat). Desktop-first with a notice under 1024px; the list route works on phones. |
| organizer_tickets_stock | event workspace, tab Ticket types (`PerformanceSaleEditor`) | [png](screens/organizer_tickets_stock.png) | DataTable, Card, Field, MoneyInput, Badge, Button | **Conflict**: the mockup is a flat "tier" table with capacity per tier. The real model is stock pools holding capacity, with ticket types sharing a pool; keep the pool cards and the "How stock pools work" help. "Max / order" does not exist (only min per order). Prices are VND only. Duplicate tier is not built. |
| organizer_assign_seats | event workspace, tab Assign seats (`PerformanceSeatAssignments`) | [png](screens/organizer_assign_seats.png) | Card, ListItem, Badge, Button | Real: pick a ticket type, click seats, bulk section/row actions, legend counts, accessible row list. "Box select" and "Row select" modes are not built; keep the real bulk actions. |
| organizer_review_submit | event workspace, step Review performance (`ReviewPerformance`) | [png](screens/organizer_review_submit.png) | SetupChecklist (new), Card, DataTable, DateTimePicker, Button, OptionCard | Real: summary groups, blocking issues with "Fix in ..." links, release choice (as soon as approved or scheduled time), Submit for review, publication status. **Invented**: "Potential gross" per tier (money projection, drop), "within 24 hours" review promise, "Note for reviewer" (no field), "Save draft" on this step. |
| organizer_live_performance | event workspace, released performance panels (sales controls, check-in) | [png](screens/organizer_live_performance.png) | StatTile, MeterBar, Card, DataTable, Badge, Button, ConfirmDialog | Real: sell-through, tickets sold (net sales only with FINANCE), check-in progress with online/offline and guest counts, refund requests waiting, sales controls (pause, resume, postpone and cancel requests). **No backing**: "Sales by ticket tier" with net sales on this panel (the Sales report has a by-ticket-type view; link to it), "Edit prices" after release (only names, prices and windows via sale revision), "Download check-in list (CSV)" (no organizer API). |
| organizer_guests_comps | event workspace, step Guests (`PerformanceGuests`) | [png](screens/organizer_guests_comps.png) | DataTable, Dialog, Field, Badge, Button | Real today: CSV import, batch status, guest search API. **Not built, mockup shows**: pass ID, guest type "Press / Sponsor", seat assignment per guest, "Resend QR" (guests are not ticketed). In scope for this change: "Add guest" with the import's validation (PR4) and a static CSV template. Counts use "complimentary passes issued" only if backed by guest data. |
| organizer_orders | `/organizer/orders` AdminOrdersPage `apiScope="organizer"` | [png](screens/organizer_orders.png) | PageHeader, FilterBar, DataTable, Badge, DateRangePopover, Pagination, StatTile | In scope: page/size/from/to/q, **Export orders** (FINANCE, CSV, up to 10,000 rows). Real statuses: Awaiting payment, Paid, Expired, Cancelled, Payment failed, Refunded ("Pending" and "Refund requested" are not order statuses). Buyer name/email per row needs checking against the list API (lookup by email exists). **Not built**: "Resend e-tickets", "Issue refund" (organizers approve or decline buyer requests only), payment method detail beyond provider. |
| organizer_reports_statements | `/organizer/reports?view=statements` (`StatementsView`) | [png](screens/organizer_reports_statements.png) | SegmentedControl, DataTable, Badge, Button, ConfirmDialog | **Conflict**: monthly "All concerts" statements, "In progress / Closed" status and `STM-2027-03` ids. Real statements are per ended performance or event, numbered, with revisions and "Up to date / Out of date / Superseded" states, PDF and CSV. Keep the issue confirm dialog and "not invoices or payouts" footnote. No payouts. |
| organizer_reports_reconciliation | `/organizer/reports?view=reconciliation` (`ReconciliationPage`) | [png](screens/organizer_reports_reconciliation.png) | SegmentedControl, KpiCard, DataTable, DateRangePopover, Button | **Conflict**: the mockup is a payment-channel summary (MoMo, VNPAY, cards, "Matched", "Pending"). The real report is per transaction with totals (Transactions, Paid order sales, Verified collections, Awaiting sync, Latest snapshot) and a date-basis filter. Keep the real table; a per-provider grouping needs an API and is out of scope. Card payments are not a provider. |
| organizer_reports_operations | `/organizer/reports?view=operations` (`OperationsReportsPage`) | [png](screens/organizer_reports_operations.png) | SegmentedControl, DataTable, DateRangePopover, Badge | **Conflict**: the mockup is door throughput (check-in by gate, peak scans per minute, gate staff, rejected scans). The real Operations report lists performances with status, publication state and Ticketing/Check-in sync. No gate or scan-rate API. Keep the real table. |
| organizer_organization_settings | `/organizer/settings` OrganizationSettingsPage | [png](screens/organizer_organization_settings.png) | PageHeader, Card, Field, Select, Badge, Button | Real: Profile (display name read-only, contact email, phone, website, logo), Statement details (legal name, tax code, billing address), Reporting (time zone, display currency VND/USD), per-card save and unsaved marker. **Not backing**: "Verification: Verified", "Default refund policy" (refund policy is per event), "Default time zone" for concerts (the setting is the reporting zone), "Saved venues" count, a single global "Save changes". "Buyer support email" and "Hotline" map to contact email and phone. |

### Organizer migration status

Complete: every `/organizer` route renders under `OrganizerShell`; `OperationsLayout` has no organizer mode, the second concert sidebar and `OrganizerRevenuePage` are deleted, and the `.operations-shell organizer-legacy` wrapper is gone (the legacy `--ink`/`--surface` palette still reaches the remaining legacy CSS through the `.tb-shell` bridge in `tokens.css`). Organizer-only legacy CSS and orphaned strings were removed. Event workspace sub-panels still use `Performance*.css`; moving them onto `components/ui` is future work. The backend revenue endpoints stay.

### Screens without a mockup

Compose from existing `components/ui` and the closest Admin screen.

| Screen | Route / page | Admin analogue | Shared components | Notes |
| --- | --- | --- | --- | --- |
| Events list, populated | `/organizer/events` | [events_directory](screens/events_directory.png) | PageHeader, FilterBar, DataTable, LifecycleBadge + SalesBadge, Thumbnail, Pagination | Two badges (lifecycle and sales) instead of the single bold status; "Content change in review" badge; changes-requested reason; per-event sold/capacity from the new progress endpoint; Duplicate event action; filtered-empty state with "Clear filters". |
| Event workspace frame and performances | `/organizer/events/:eventId` | [event_workspace](screens/event_workspace.png) | PageHeader (entity), Stepper, Select, Menu, Card | Replaces the second sidebar: stepper, performance switcher, Add performance and More menu live in the page. Legacy read-only concert summary. |
| Scheduling dialogs | add several dates, duplicate performance, apply pricing, venues | [review_queue](screens/review_queue.png) (dialog patterns) | Dialog, ConfirmDialog, DateTimePicker, Field, Button | Existing behaviour and copy stay; restyle only. New: Duplicate event dialog. |
| Event preview | `/organizer/events/:eventId/preview` | none (buyer page) | Callout, Button | Only the top "Preview" ribbon and back link are organizer UI. |
| Order detail | side panel on `/organizer/orders` | [order_detail](screens/order_detail.png) | PageHeader (entity), Card, DataTable, DescriptionList, Timeline | Items, tickets, payment attempt, refund cases, email delivery. No Resend or Void actions. |
| Refund requests | `/organizer/refund-requests` | [refund_requests](screens/refund_requests.png) | PageHeader, SegmentedControl, DataTable, ConfirmDialog | Approve, Decline with required note, Retry hand-off. Add the refund's effect on net sales (from sales summary `refunds`, FINANCE). |
| Members | `/organizer/members` | [users](screens/users.png) | PageHeader, FilterBar, DataTable, Badge, ActionMenu, Dialog | Invite, edit grants, remove, pending invitations, and the new active/inactive switch. |
| Access and locked states | no organization, missing grant, no EVENTS, report not allowed | [settings](screens/settings.png) (read-only notices) | EmptyState, Callout, Button | Name the missing grant and who can grant it. No-organization state: invitation email, contact TicketBox; no Apply button (apply needs an admin-issued token). |
| Dialogs and confirmations | unsaved changes, delete event/performance, remove member, issue statement | [refund_requests](screens/refund_requests.png) | ConfirmDialog | No `window.confirm`. |
| Mobile (390px) | list routes, orders, refunds, members, settings, dashboard | none | AppShell drawer, DataTable card layout | Map editor and seat assignment are desktop-first with a notice under 1024px. |

### Conflicts and invented content to avoid

- **Fees, commission, payouts**: none of the 17 mockups show a TicketBox fee, but the reports mockups use "Matched amount" and statements read as settlements. TicketBox has no fee or commission concept and no payouts or bank details. Never add fee, commission, net payout or balance figures. The statements footnote stays "net sales, not invoices or payouts".
- **Currency**: mockups use `₫` consistently (no `$`). Format every amount with the value's currency; never hard-code `$`. Ticket prices are VND only.
- **Invented metrics and fields**: "Across 4 active concerts", Recent activity feed, potential gross per tier, peak scan rate, check-in by gate, payment-channel summary, verification status, guest pass IDs, "Resend QR", "Resend e-tickets", "Issue refund", "Max / order", box select, notification inbox.
- **Sub-14px text**: the tokens give a 14px minimum (`label-sm`); the map starter mockup has one `text-[10px]` label. Use 14px or larger everywhere.
- **Not built (brief §3.12) that mockups show**: Download check-in list CSV, per-tier sales on the live panel, guest pass type/seat/Resend QR, Duplicate tier. In scope instead: organizer order export, duplicate event, per-event sold/capacity, KPI comparison, add single guest and CSV template, member active switch.
- **Decided not to build**: organizer notifications inbox, non-VND ticket prices, payouts and bank details.

### Navigation (all mockups)

Every mockup shows the same shell: pills Dashboard, Events, Orders, Refunds, Reports, More (Members, Settings), an
organization switcher and the account chip. Counts: Events badge = changes requested; Refunds badge = waiting. Only these
two counts have data. Event steps live inside the event page, with no second sidebar.

### Rendering notes

- `node scripts/design/render-stitch.mjs` renders admin and organizer mockups at 1440px, full page.
  Setup: `npm ci --prefix scripts/e2e && npx --prefix scripts/e2e playwright install chromium`.
- Fonts (Mulish, Radio Canada Big, Spline Sans Mono, Material Symbols) load from Google Fonts. Radio Canada Big and Spline
  Sans Mono have no Vietnamese subset; the product uses Radio Canada for body text and Mulish for headings.
- **Images fail**: posters and avatars point to private `lh3.google.com` Stitch assets that fail in the browser, so
  thumbnails show broken-image alt text.
- Some mockups ship with a menu or dialog open (the "More" menu, the order detail panel, the tier editor, the date picker), and
  the render shows it open.
- Every mockup is light only. Dark values come from `tokens.css`.
- Renders are not byte-stable between runs; re-render only the screens you change.

## Audience (buyer) redesign

Audience pages follow the Stitch mockups with their own visual system: `--aud-*` tokens (`src/app/audience.css`), `src/components/audience` and self-hosted Inter and Plus Jakarta Sans. They share nothing with the Admin and Organizer workspace style (`--tb-*`, `components/ui`); see `frontend/DESIGN_SYSTEM.md`. The 20 Stitch mockups are in `stitch/audience/<screen>/code.html` (visual references, never run; render with `node scripts/design/render-stitch.mjs audience_<screen>`) and the renders are `screens/audience_*.png`. Specification: `openspec/changes/audience-redesign`. The mockups are inspiration: where they conflict with the real workflow, data, accepted decisions or accessibility, they lose.

### Dropped everywhere

- **Brand and invented data:** "Stagepass", names, order codes (`SP-2026-…`), prices, counts and urgency. TicketBox shows real data; money uses the data's own currency.
- **Fees:** "Service Fee", "Order Processing Fee", "Fees" blocks. TicketBox has no fees; prices are all-in.
- **No product model:** saved artists and on-sale email alerts, SMS alerts, "Preferred city", Add to Wallet (out of scope since U7), per-ticket "Gate", artist card with photo (only `artistBio` text exists), "Queue ID", "Bot detection is live", a "Help" link without a destination.
- **Style:** text under 14px (raised to 14px), off-token colours, a `®` after the brand (the brand is written "ticketbox"). The mockup Inter and Plus Jakarta Sans faces are used (self-hosted, with Vietnamese coverage).

### Per screen (kept / adapted / dropped)

| Mockup | Route | Kept | Adapted or new | Dropped |
| --- | --- | --- | --- | --- |
| `home` | `/` | Black hero band with the lead highlight poster and four highlight tiles, status tabs, ruled uppercase row headings with "See all", 4-column cards | Search moved to the header (What/Where/When); the hero lead is the first real highlight and links to the catalogue; rows (on sale, opening soon, this week, sold out) come from the real Discovery and Availability APIs; posters fall back to the generated poster | Fake suggestions, "Cities" and "Help" links |
| `event_catalogue_events` | `/events` | Ruled uppercase title, applied-filter chips, sort, side filter panel with radio lists and genre chips, cards with status label and price on one line | Mobile drawer, real facets (category select, genre chips, city, date with a custom range, price, sale status), load-more and error states; every card names its sale state (green when on sale) | Hard-coded counts |
| `event_detail_events_eventid` | `/events/:eventId` | Breadcrumb, black band with poster, facts and actions, date cards, ticket-type list with all-in price, "Good to know", map preview, related events | Sticky Get-tickets panel with quantity and one state-driven action; sale states (waiting room, upcoming countdown, sold out, paused, closed, cancelled); organizer preview banner; share and calendar | Artist card and photo |
| `waiting_room_waiting_room` | `…/waiting-room` | Step bar, large "people ahead" figure, three tip cards | Before-open countdown, ETA range, progress, alerts, checklist, duplicate-tab and reconnect states | Queue ID, bot-detection claim |
| `choose_tickets_tickets` | `…/tickets` | Compact header with steps and timer, map-first layout, selection panel with subtotal, legend | List tab and accessible route, filters, hold verification and conflict messages, expired-hold recovery | Fixed quantity chips |
| `checkout_checkout` | `/checkout` | Single-column sections and a sticky summary with the total | Real providers only (test provider outside production), 15-minute deadline, terms, refund policy from the event, failure, recovery and cancel states | Fee lines, "Mobile Entry – Free" decoration |
| `payment_result_checkout_result` | `/payment/result` | Result card with key facts | Eight real outcomes, progress steps, reconciliation and support reference | Tab-style Succeeded/Pending/Failed switch |
| `booking_confirmation_booking_confirmation` | `/booking-confirmation`, `/orders/:id/confirmation` | "You're going to…", ticket list with QR, what's next | Real QRs and states (issuing, error, multiple orders), directions, calendar | "Mobile Entry Ready" badge |
| `my_tickets_my_tickets` | `/my-tickets` | Uppercase title with Upcoming/Past tabs on the right, 3/9 event card (16:9 poster, tag, title, date and venue, ticket rows with primary action) | One card per event (poster, title, date and venue, ticket count and status summary such as "3 valid, 1 used") with a single primary action: View tickets (Show QR for one ticket) opens a pass viewer dialog (one QR at a time, prev/next, arrow keys, swipe, numbered strip, x of n). Compact ticket list under the card, collapsed when more than 2 tickets, with quiet text links Show QR and Details (non-valid rows show their status and Details only). Status filter chips, refresh, disruption banners, incoming offers | "Transfer" shortcut and order number on the list
| `ticket_detail_my_tickets_ticketid` | `/my-tickets/:ticketId` | Centered 32rem pass: cobalt head with ticket type and event, black seat strip, QR box, mono code, date and venue, two actions | Offline copy, full-screen QR, add to calendar replaces Add to Wallet, transfer panel and details cards below the pass, how to enter | Add to Wallet, gate, doors time, "ticket 1 of 2"
| `transfer_offer_transfers_token` | `/my-tickets/transfers/:id` | Centered 36rem card: hero poster, tag, headline, body, inset event box, Accept and Decline | Sender and receiver views, expiry line, all final states (tag and note), view ticket after accepting | "1 ticket" count (an offer is always one ticket)
| `order_history_account_orders` | `/account/orders` | Account sidebar (name, email, sections, unread count, sign out) and uppercase title; row cards with mono reference, status tag, title, date, payment method, total | Filter chips, continue-payment, check-payment and event-tickets actions; Security and Preferences stay separate sections | Poster and line items on the list, invented refunded amounts
| `order_detail_account_orders_orderid` | `/account/orders/:id` | Centered 48rem receipt: reference, event title, status and method tag, itemized tickets, total, actions | Dates, paid time, transfers of the order, refund panel (request, review, decision, progress), status timeline card, print; all-in price note replaces the fee row | Fee line, "Void ticket", ticket codes per line
| `profile_account_profile` | `/account`, `/account/security`, `/account/preferences` | Account sidebar and bordered panel with uppercase title; two-column fields, right-aligned primary action | Read-only fields with Edit (name and phone editable, email fixed), security (reset by email), language and theme | Preferred city, alert toggles (no backing)
| `notifications_account_notifications` | `/notifications` | Account sidebar, uppercase title with Mark all as read, bordered entries, unread entries outlined in cobalt | The seven real types, links per type, grouped by day, older pages, errors, filter chips | On-sale reminders
| `waiting_room_waiting_room` | `…/waiting-room` | Black stage (black bar, banner with the event image, four-dot step bar), white card with a cobalt top rule, uppercase title, large figure, progress track with a round marker, dark tip cards, white "choose tickets" strip | Before-open countdown, ETA range, alerts, checklist (dark card), duplicate-tab and reconnect states, closed and admitted states, leave action | Queue ID, "?" help button, tip carousel arrows and dots (the three tips are static), the "s" letter in the marker |
| `choose_tickets_tickets` | `…/tickets` | One cobalt bar with the event, three steps (waiting room, tickets, payment) and the hold timer; bordered map card with a black stage, filled-dot legend, tinted selected section; offers as one bordered list; "your selection" card with remove icons, subtotal and the green action | Map/list tabs below 1024px (both panes side by side above), accessible route, hold verification and conflict messages, expired-hold recovery, back link, accessible-seat filter, release link | Quantity dropdown (quantity is set per offer), "2 of 4 tickets" is shown only when more than one ticket was requested |
| `checkout_checkout` | `/checkout` | Light-grey page with white hairline cards, cobalt bar with the title and the payment deadline, radio-first provider cards, one summary card led by the total with the green action | Real providers only (test provider outside production), terms, refund policy from the event, failure, recovery and cancel states, event name and order number | Fee lines, "Mobile Entry – Free" decoration, "MoMo & VNPAY verified" caption |
| `payment_result_checkout_result` | `/payment/result` | Cobalt bar "Payment status", centred card with icon, headline, key-facts box (order, event, method, amount) and actions | Real outcomes (confirming, waiting, review, expired, closed, unavailable), progress steps while confirming, reconciliation and support reference | Tab-style Succeeded/Pending/Failed switch (success redirects to the confirmation) |
| `booking_confirmation_booking_confirmation` | `/booking-confirmation`, `/orders/:id/confirmation` | Hero card ("You're going to…", order number, View my tickets), event card with image, calendar, order details and directions, tickets card with total paid | Real QR passes (issuing, error and multiple-order states), what's next | "Mobile Entry Ready" badge, "View receipt" (order details instead) |
| `my_tickets_my_tickets` | `/my-tickets` | Upcoming/Past tabs, order cards with actions | Grouped by event, one primary action opening a multi-ticket QR viewer, compact collapsible ticket list, status filter, disruption banners, incoming transfer offers | "Transfer" shortcut on the list |
| `ticket_detail_my_tickets_ticketid` | `/my-tickets/:ticketId` | Pass card (section, row, seat, QR, status) | Offline copy, full-screen QR, how to enter, transfer panel and all its states | Add to Wallet, Gate |
| `transfer_offer_transfers_token` | `/my-tickets/transfers/:id` | Centered offer card with Accept and Decline | Sender and receiver views, all final states | — |
| `order_history_account_orders` | `/account/orders` | Row list with status, date, total | Filters (All, Needs action, Closed), continue-payment and check-payment actions | Invented refunded amounts |
| `order_detail_account_orders_orderid` | `/account/orders/:id` | Receipt layout with items and total | Status timeline, payment method and paid time, refund panel (request, review, decision, progress), print | Fee line, "Void ticket" |
| `profile_account_profile` | `/account`, `/account/security`, `/account/preferences` | Account side navigation, details form | Personal details, security (reset by email), language and theme | Preferred city, alert toggles |
| `notifications_account_notifications` | `/notifications` | Uppercase title, grouped list with type icons, mark all as read | The seven real types, links per type, older pages, errors; unread and read tabs | On-sale reminders, the account side navigation (it is owned by the wallet pages and is not on this page yet) |
| `sign_in_login`, `register_register`, `forgot_password_forgot_password`, `reset_password_reset_password` | auth routes | No header. A centred split card on a plain page: dark left panel (uppercase WELCOME with a short blue rule, one value-proposition paragraph, the ticketbox mark bottom-right) and a white right panel with the uppercase title, helper text, fields, full-width primary button and links; stacks on mobile with the dark panel as a compact top band. Language and theme sit small at the top-right | Return-to destination, show/hide password, rate-limit and expired-link states | "Remember me", the Google sign-in notice, mockup placeholder text |
| `not_found` | `*` | Large 404 code, message, two actions | Inside the buyer shell | — |
| (no mockup) | event options, disruption banners, organizer preview, empty and error variants, dialogs, mobile | — | Composed from the nearest mockup and existing `components/ui` | — |

### Result (first pass, superseded)

The notes below describe the first pass on the workspace tokens, which the product owner rejected. The Audience foundation replaced those tokens, components and fonts (see the next section); only the per-page behaviour notes still apply.


- **Discover and access** (home, catalogue, event detail, auth, notifications, 404): built on `PublicLayout`, `AuthLayout` and `components/ui` as planned. The page stylesheets `HomePage.css` and `ConcertDetailPage.css` were left empty by the rewrite and are deleted; `EventDetail.css` keeps only the poster, ticket-list and info-grid rules the page still uses. At 320 px the auth header lets the language select shrink (it ellipsizes "Tiếng Việt") instead of overflowing.
- **Purchase** (waiting room, ticket selection, checkout, result, confirmation): uses `BookingHeader` with `PurchaseProgress` and `HoldTimer`, with a Map and List switch and a docked action bar at 390 px. The design fixtures reach checkout at `/checkout?orderId=…`, not `/checkout/:id`.
- **Wallet and orders:** the ticket pass shows Section, Row and Seat as tiles; below 480 px the Section tile takes the full width and wraps by word, so long names no longer break mid-word.
- **Cleanup:** `buyer-theme.css` is gone (its remaining rules sit in the last block of `app.css` on `--tb-*` tokens); `app.css` went from 7,074 to about 3,470 lines; colour literals in the baseline went from 950 to 524. The legacy variable bridge in `tokens.css` stays as a smaller set because workspace and shared stylesheets still read it (see `frontend/DESIGN_SYSTEM.md`). Page titles that fell back to Inter now use `--tb-font-display`; text under 14 px in buyer-facing stylesheets was raised to 14 px. The "Organizer preview" fixture mocked an endpoint the native event page no longer calls and now mocks `/api/organizer/manage/v2/events/:id/preview`.

### Foundation (Audience visual system)

- **Adopted from the mockups:** the Tailwind palette (light and dark) as `--aud-*`, 4px corners, black utility strip, cobalt header with segmented Where/When/What search, black hero, uppercase tracked section headings, dark footer, minimal booking bar.
- **Adapted:** text below 14px raised to 14px; 44px touch targets and visible focus added; language, theme and account sit in the single cobalt header (the black utility strip was removed); search keeps the real filters Catalog applies; icons are `lucide-react` instead of Material Symbols; prices are all-in with no fee lines.
- **Dropped:** invented data, fees, the "Stagepass" name, features without a product model (see the list above).

### Final verification

- **Dark mode:** text on black or cobalt surfaces (strip, header, footer, dark buttons, ticket tiles) uses `--aud-on-brand` and `--aud-on-hero`, never `--aud-on-primary`, which flips to dark navy in dark mode because it belongs to the lighter dark primary.
- **Touch targets:** tabs, category links, breadcrumb links and the footer wordmark are at least 44px in both directions. The legacy `.notification-badge` (10px) is overridden for the Audience surface.
- **Header (revised after owner review):** the black utility strip is gone; language, theme, search trigger, My tickets and account live in the cobalt header. The Where/When/What search bar renders only on discovery routes (home `/` and the catalogue `/events`), as in the mockups; event detail, the purchase flow, account and wallet pages, notifications, 404 and auth have none (a single compact blue row). `buyer-navigation-auth` protects that rule and the aligned compact header.
- **Category mega-menu:** Concerts, Festivals, Sports, Arts Theater & Comedy and Family are buttons that open a full-width dark panel under the bar (click or Enter/Space; arrows move, Escape closes and returns focus, outside click closes; on narrow screens the panel opens in flow under the bar like an accordion). POPULAR shows up to six genre tiles from the real taxonomy (`/api/v2/classifications`, filtered to genres with upcoming events from the discovery facets); a tile uses the poster of a real upcoming event of that genre when one exists, otherwise a token gradient. DISCOVER MORE lists every genre with events plus "All <Category>"; "See all <Category>" links to `/events?segment=`. "All events" stays a plain link. No genre is invented and no counts are shown.
- **Width:** one container token, `--aud-page-max` (1600px) with fluid gutters `--aud-page-margin` (16 to 48px), applied through `--aud-content-width` (content) and `--aud-page-outer` (padded blocks) to header, footer, hero, home, catalogue, event detail, booking, wallet and account pages. Card grids go to 4 columns at 1024px and 5 at 1680px (catalogue results: 3 and 4). From 1920px the audience surface is scaled with CSS `zoom` (1.1 at 1920, 1.25 at 2400) so a 2560px monitor shows larger posters and type instead of empty margins; text stays at or above 14px. Intentionally narrow: pass cards, result and status cards, forms.
- **Selected payment method:** the checkout option keeps its 2px cobalt border (a specificity bug made it grey).
- **Workspace:** the 14px-minimum pass had also raised about 45 legacy font sizes in `app.css` that Admin, Organizer and Staff still use; those are restored to the values on `main`, so the workspace renders as before.
