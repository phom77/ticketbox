# Admin workspace redesign (Stitch)

This folder holds the visual references for the Admin workspace redesign and the plan for moving the
existing screens onto them.

- `stitch/`: the Stitch export, unchanged (one `code.html` per screen plus `ticketbox_admin_design_system.md`).
  These are visual references, not code to copy.
- `screens/`: each mockup rendered at 1440px wide, full page (`node scripts/design/render-stitch.mjs`).
- Tokens: `frontend/src/app/tokens.css`. Rules: `DESIGN.md` at the repository root.

## Audit summary (2026-12-04)

| Area | Current state |
| --- | --- |
| Framework | React 18 + TypeScript 5, Vite 8, React Router 7 (`frontend/src/app/App.tsx`) |
| Styling | Tailwind 4 is installed but almost unused. Components use colocated CSS files with class prefixes (`adm-`, `ops-`) on CSS variables (`--ink`, `--surface`, `--cream`, `--coral`, `--ops-*`) scoped to `.operations-shell`. |
| Theme | Light/dark via `useThemePreference` (persistent, `data-theme` on the workspace shell). Fonts: Manrope/DM Sans plus a local "TicketBox Dong" face for ₫. |
| Components | `components/ui/` (the library every admin page now uses) and the remaining `components/admin/` pieces (AdminPageHeader, KpiTile, ActionMenu, AdminConfirmDialog, MoneyInput, pickers; the old AdminSection, StatusBadge, DataTable, FilterBar, DescriptionList and Timeline were deleted), `components/feedback/` (toasts, skeletons, modal portal), `WorkspaceSelect`/`SearchableWorkspaceSelect`/`WorkspaceCombobox`. Icons: lucide-react. |
| Layout | `AdminShell` serves `/admin`. `OperationsLayout` now serves only `/organizer` and `/staff` (its admin mode and navigation were removed): dark collapsible sidebar, top bar with language, theme toggle and account menu, modal drawer below 1150px. |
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
| (no mockup) | `/organizer/*`, `/staff/*` | closest by page type | all | Out of scope for the admin redesign; they keep `OperationsLayout`. |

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
`components/ui` to retire those files. Organizer and staff pages are not redesigned.
