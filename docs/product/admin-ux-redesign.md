# Admin UX redesign

Audit of every Admin screen on 29 November 2026 (live local stack, 1440 px and 390 px, light and dark), the product owner's answers to the follow-up questions, and the delivery plan. It supersedes the visual and Settings parts of [admin-workflow-audit.md](admin-workflow-audit.md); the support-access and ownership decisions there still stand.

## Findings

### Cross-cutting

1. **No shared page building blocks.** Pages hand-roll `<details>`, unlabeled `<p>` lines and their own tables, so header heights, empty states and spacing differ even between tabs of one page.
2. **Menus are clipped.** `components/admin/ActionMenu.tsx` renders its list inside the row. Scrolling table wrappers clip it (Live operations, order ticket "Change status"); on Organizations the items render inline as one string.
3. **English copy is machine-translated.** 431 `en/admin.json` keys are Vietnamese slugs; Notifications shows "Announcement", "FIGURED", "Synchronising folder", "Manual Calendar", "The time". Raw enums leak (`PAYMENT_SUCCEEDED`, `STAFF`, `MOCK`, `PROCESSED`).
4. **Typography and dates drift.** Several headings and tables fall back to Arial; dates mix `11/26/2026` and `Nov 26, 2026`; "(ICT)" is appended everywhere.
5. **Screens disagree on the same facts.** Four "past" rules: the events list ages by end time, Live operations by sale end in the browser clock, the report and dashboard use the stored status forever. Legacy concerts have no organization, the list prints a hard-coded "TicketBox", the detail says "No owning organization". Live operations hides legacy rows, so the dashboard counts 2 on sale, Live operations lists 1 and the report 5.
6. **Navigation is crowded.** Up to three nav columns (rail, Events submenu, per-event menu) take about 450 px; create, reconciliation and open-operations have duplicate entry points; Events / All concerts / All events name one thing.

### Backend defects found during the audit

- `GET /api/admin/settings/payment` returns 500: Ticketing reads Payment's reply as `Map<String, List<…>>` but the reply has a string `service` field.
- Settings shows dead values: Ticketing `payment.maxConcurrentCreates` and `payment.reconciliationIntervalMs` are read by nothing.
- Settings claims a 24-hour reset link lifetime; links expire after 30 minutes.
- Unpaid order expiry (15 min) and refund escalation (3 days) are hard-coded in two places each, frontend and backend.

## Product decisions (29 November 2026)

| Topic | Decision |
|---|---|
| Data | Local data only. Existing data and APIs may change freely; released Flyway migrations stay untouched and new migrations do the work. |
| Settings | Editable business settings in a store owned by each service, plus a read-only **System status** in plain language. No environment variable names in the UI. |
| Dashboard | Sales KPIs with previous-period change, trend and top events; sell-through for on-sale and upcoming performances; payment health by provider. Live check-in and waiting-room load are out of scope. |
| Navigation | One flat sidebar. Review queue and Live operations are top-level items with counts. Event sections are tabs in the event page. |
| Legacy concerts | Become native events owned by organizations (a TicketBox house organization), so every screen uses one model and one status vocabulary. |
| Order detail | Full page `/admin/orders/:id` with timeline, tickets, payment, email delivery and audit log. |
| Status | Two badges: lifecycle (Draft, In review, Scheduled, Live, Ended, Cancelled) and sales (Not on sale, On sale, Sold out, Sales closed). |
| Devices | Desktop-first; every screen works at 390 px with tables collapsing to cards. |
| Delivery | This plan and the OpenSpec changes, then autonomous build into `feat/admin-ux-redesign`; the final PR is left for the product owner. |

Agent decisions taken under that mandate (recorded in [ADR 0009](../adr/0009-admin-status-and-settings.md)):

- **Legacy data is replaced, not converted.** Converting the 21 seed concerts in SQL means hand-building matching projections in four databases with reused ids. Instead, new migrations remove the legacy seed rows, Identity adds the TicketBox house organization, and `scripts/seed/demo.mjs` creates a native demo catalogue (events in every state, orders, refunds) through the real APIs, so projections are built by the services themselves.
- **Lifecycle ages by time.** A performance is Live between start and end and Ended after its end (or start + 4 hours when no end is set) without an admin action. Sales close at the sale end. Catalog computes both badges in one place; every admin endpoint returns them.

## Target navigation

```
Dashboard
Events                 (list, then event page with tabs)
Review queue      (n)
Live operations
Orders                 (list, then /admin/orders/:id)
Support cases     (n)
Refund requests   (n)
Reports                Sales · Operations · Reconciliation (tabs)
Organizations
Users
Notifications
Settings               Business settings · System status (tabs)
```

"Create event" lives on the Events page header and the dashboard header only. `/admin/reconciliation` redirects to the Reports tab.

## Shared building blocks

Built first, then used by every screen (`frontend/src/components/admin/`):

- `AdminPage` header (title, one-line description, actions) and `AdminSection` card with consistent padding.
- `DataTable`: column definitions, whole-row link, sticky header, natural height (no fixed-height scroll box), pagination, loading skeleton, empty and filtered-empty states, card layout below 760 px.
- `ActionMenu` rendered in a portal and positioned to the trigger (flips near edges), used for every row menu.
- `LifecycleBadge`, `SalesBadge`, `StatusBadge` with one tone map; no raw enums.
- `KpiTile` (value, previous-period change, sparkline) and chart wrappers on the existing `TrendChart`.
- `FilterBar` (search applied on type with debounce, `WorkspaceSelect` filters, chips, clear).
- `Timeline`, `DescriptionList` (labeled key-values), `ConfirmDialog` for privilege and money actions.
- One date formatter: `Nov 26, 2026, 10:19 PM` in tables, the timezone named once per page.
- Font fix: workspace headings and tables use the workspace font stack; no Arial fallbacks.

## Screens

| Screen | Target |
|---|---|
| Dashboard | Period switcher (Today / 7 days / 30 days). KPI row: net sales, tickets, orders, refunds, each with change and sparkline. Sales trend next to top events. Sell-through table for on-sale and next-7-days performances (sold/capacity bar, tickets per day). Payment health: success, failed, unknown and abandoned by provider. "Needs action" shows only non-empty queues as cards with count and oldest age; one quiet line when all are clear. No "Updated" timestamp; data refreshes in the background. |
| Events | `DataTable`: poster, title, organization, next performance, lifecycle and sales badges, sold/capacity, clickable rows; search, lifecycle, sales and organization filters. |
| Event page | Header with owner, badges and actions (Edit in organizer workspace as support, View report). Tabs: Overview (labeled description, performances table), Performances, Sales, Orders, Reviews. |
| Create event | Organization picker; the TicketBox house organization exists, so no dead end. |
| Review queue | Tabs with counts (Releases, Content changes, Schedule requests), default "Waiting for decision", oldest first. Each item is a card: header (event, organization, waited, Preview), labeled Schedule / Venue and visibility sections, ticket-type table, sticky decision bar (Approve; Request changes and Reject need a reason). Decided items under History. |
| Live operations | `DataTable` of performances now and next 7 days by default: event, venue, start, badges, sold/capacity, row menu (Pause sales, Postpone, Cancel, View orders) with the existing impact preview. |
| Orders | One search (reference, email or phone), filter chips (event, performance, status, provider, date), clickable rows, pagination. |
| Order page | Header: reference, status, total, buyer, primary actions (Refund, Resend tickets). Timeline from the order event store, ticket issuance and email delivery. Sections: Items, Tickets (status changes with confirmation and audit), Payment (provider, transaction, attempts), Email delivery (retry), Audit log. Copy buttons for ids. |
| Support cases | One queue, kind filter with counts, row links to the order page; one empty state. |
| Refund requests | Age badge, order link, amount and buyer, approve/decline with a confirmation that states the refund amount. |
| Reports | One filter bar for all tabs (period presets, organization, event); styled date pickers; tables in `DataTable`; no truncated selects. |
| Organizations | Directory with status, members, live events, net sales (30 days), joined; applications as a filter tab. Organization page tabs: Overview (KPIs, profile), Events, Members (lock with confirmation), Support sessions, Settings (may sell tickets). |
| Users | Search, role and status filters, role badge, "Change role" and "Lock" dialogs with confirmation. |
| Notifications | Grouped by message with channel icons, filters (status, type, event), Retry failed, "Send reminder" in a dialog; correct copy and Vietnamese subjects with diacritics. |
| Settings | Business settings (editable): unpaid order expiry, shopping session length, refund escalation, waiting-room opening and capacities, email sender name, support and terms links, USD rate. System status (read-only): email delivery, payment providers, poster and logo storage, artist-bio AI, password reset, each with what it affects. |

## Delivery

Integration branch `feat/admin-ux-redesign` from `feat/admin-workspace`; its final PR targets `feat/admin-workspace`, so PR #40 carries everything to `main`.

| PR | Scope | Depends on | Review |
|---|---|---|---|
| 1 | Plan, OpenSpec changes, ADR 0009 | — | — |
| 2 | Web foundations: building blocks, portal menus, fonts, dates, flat navigation, admin copy rewrite (en and vi) | 1 | combined review at the end |
| 3 | `admin-status-and-demo-data`: canonical badges, house organization, legacy seed removal, demo seed script | 1 | Opus |
| 4 | `admin-business-settings`: settings stores and APIs, System status, payment settings fix | 1 | Opus |
| 5 | `admin-insights-apis`: dashboard metrics, order detail and timeline, ticket audit, user and notification filters, organization stats | 3 | Opus |
| 6 | Screens A: Dashboard, Events, Event page, Review queue, Live operations | 2, 3, 5 | Sonnet self-check |
| 7 | Screens B: Orders, Order page, Support cases, Refunds, Reports, Organizations, Users, Notifications, Settings | 2, 4, 5 | Sonnet self-check |
| 8 | Walkthrough fixes, final PR | all | one combined UI review |

PRs 2, 3 and 4 run in parallel; 6 and 7 run in parallel once their APIs land.
