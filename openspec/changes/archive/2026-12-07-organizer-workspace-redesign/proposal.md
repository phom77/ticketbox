# Organizer workspace redesign

## Why

The Admin workspace now runs on the new design system (`AppShell`, `components/ui`, `tokens.css`, `DESIGN.md`). The Organizer workspace still uses `OperationsLayout` in organizer mode: a dark sidebar, a second "Concert" sidebar inside events, native date inputs, a hand-built trend chart and `window.confirm` prompts. Access states say only that a section "has not granted access" and never name the permission. A new organization with no membership can only log out. Product-owner feedback asks for guided workflows, explained access states and readable, permission-aware workspaces (see `docs/product/organizer-concert-ux-feedback.md`).

The Stitch mockups for Organizer (`docs/design/stitch/organizer/`) show the target. They invent fees, `$` and metrics that do not exist; the README mapping in `docs/design/README.md` lists what is taken and what is not. The product owner approved this scope on 2026-12-05.

## What Changes

- **Shell:** the Organizer workspace moves onto `AppShell`.
  - Pills: Dashboard, Events (count of changes requested), Orders, Refunds (count of waiting requests), Reports. Members and Settings are in More.
  - The organization switcher is a top-bar utility. The support banner stays.
  - Event steps and the performance switcher live inside the event page. There is no second sidebar.
  - `OperationsLayout` organizer mode is retired (staff keeps its layout).
- **Access states:** a missing grant names the grant (`EVENTS`, `FINANCE`, `MEMBERS`, `ADMISSION`) and who can grant it. The no-organization state gives real next steps (open the invitation email, contact TicketBox) and no Apply button, because applying needs an admin-issued token. Without `FINANCE`, money is omitted, never shown as zero.
- **Ticketing (additive):**
  - `GET /api/organizer/sales/summary` accepts `compare=previous` with the Admin semantics; money is omitted without `FINANCE`.
  - New `GET /api/organizer/sales/events/progress?eventIds=` returns net tickets and capacity per event (`EVENTS` or `FINANCE`).
  - The organizer orders list gains `page`, `size`, `from`, `to` and `q`; dates are in the organization reporting zone.
  - New `GET /api/organizer/manage/orders/export` (`FINANCE`, CSV, the Admin export columns, at most 10,000 rows, `X-Export-Truncated`).
- **Catalog:** new `POST /api/organizer/manage/v2/events/{id}/duplicate` creates a draft copy of an event, and optionally of each performance. Drafts do not reach Ticketing until review, so there is no contract change.
- **Check-in:** new `POST /api/organizer/manage/concerts/{concertId}/guest-lists/entries` adds one guest with the import's validation and duplicate rules. A static CSV template ships with the web app.
- **Identity:** new `PUT /api/organizations/{id}/members/{accountId}/status` lets a member with `MEMBERS` deactivate or reactivate a member.
- **Web:**
  - Two badges (lifecycle and sales) and per-event sold/capacity in the events list.
  - The refund effect on net sales on the refunds page.
  - A dashboard "Needs attention" panel built from existing data.
  - New `ui` patterns `OptionCard` and `SetupChecklist`.
  - `DateRangePopover`, `BarChart`, `LineChart` and `ConfirmDialog` replace native date inputs, the hand-built `TrendChart` and `window.confirm`.
  - All screens restyled on the design system, Vietnamese included.
- **Seed:** `scripts/seed/organizer.mjs` on top of `bulk.mjs`, covering every organizer screen and state.
- **Not built, by decision:** an organizer notifications inbox, non-VND ticket prices, payouts and bank details. TicketBox has no fee or commission concept and none appears anywhere.
- **Responsive:** the map editor and seat assignment stay desktop-first with a notice under 1024 px. Their list routes work on phones.

## Capabilities

### New Capabilities

- `organizer-workspace`: shell, navigation, dashboard, events list, event page frame, responsive behaviour and shared UI patterns of the Organizer workspace.
- `organizer-guest-lists`: adding a single guest and the CSV template, next to the existing import.
- `organizer-demo-data`: the organizer seed.

### Modified Capabilities

- `operations-workspaces`: the two-level Concert navigation is replaced by the single shell with steps inside the event page.
- `organizer-access`: access states name the grant; member activation.
- `organizer-event-publishing`: duplicate an event as a draft.
- `organizer-sales-reporting` (introduced by the open change `organizer-sales-reporting`): period comparison, per-event progress, orders paging, filters and export.

## Impact

- **Ticketing:** `SalesReportService` and its store (comparison, progress), the organizer order list and a CSV exporter. No migration expected; an index on order creation time per organization is added only if the large-data test needs it. `docs/api.md`.
- **Catalog:** an event duplication use case in the event aggregate's application layer and one endpoint. No contract change. `docs/api.md`.
- **Check-in:** a guest-entry use case sharing the import's validation. `docs/api.md`.
- **Identity:** a member status use case with last-manager and self protection. `docs/api.md`, audit rows.
- **Gateway:** `infra/nginx/gateway.conf` routes for any new public path the existing patterns do not cover.
- **Web:** `AppShell` navigation for organizer, `components/ui`, `/admin/design-system`, organizer pages, API clients, en/vi catalogs, i18n lint, colour baseline.
- **Scripts and docs:** `scripts/seed/organizer.mjs`, `docs/design/README.md`, `scripts/design/render-stitch.mjs`.
- **Removed after migration:** `OperationsLayout` organizer mode, the second sidebar, `TrendChart`, `OrganizerRevenuePage.tsx` (unrouted) and organizer-only legacy CSS.
