# Admin insights and order detail APIs

## Why

The redesigned dashboard needs period comparisons, sell-through and payment health; the full-page order view needs a timeline, buyer and payment facts and an audit of ticket changes; Users, Notifications and Organizations need search, filters and stats. None of these exist today (29 November 2026 audit).

## What Changes

- Ticketing `/api/admin/sales/summary` accepts `compare=previous` and returns the same figures for the preceding period of equal length.
- Ticketing `GET /api/admin/insights/sell-through?performanceIds=…` returns sold, held, capacity, sell-through and tickets sold in the last 7 days per performance. The web takes performance lists and badges from Catalog and joins.
- Ticketing `GET /api/admin/insights/payment-health?from&to` returns per provider: initiated, succeeded, failed, unknown and abandoned (expired unpaid) order counts and amounts.
- Ticketing admin order detail adds `paidAt`, `provider`, `buyerId`; `GET /api/admin/orders/{id}/timeline` merges order events, ticket issuance, ticket status changes, refund cases and email delivery; orders list gains `buyerId`, `provider`, `from`, `to` filters and reference prefix search.
- Ticketing records ticket status changes in `ticket_status_changes` (ticket, from, to, reason, actor, time).
- Ticketing `GET /api/admin/organizations/stats` returns per organization live events, orders and net sales for the last 30 days.
- Identity `GET /api/admin/users` gains `q` (name, email, phone), `role`, `active`; `GET /api/admin/organizations` adds member count, status and created time.
- Notification `GET /api/admin/notifications` gains `status`, `channel`, `type`, `referenceId` filters and returns `channel`, `attempts`, `lastError`, `referenceId`.

## Capabilities

### New Capabilities

- `admin-insights`: dashboard metrics, order timeline and admin directory filters.

## Impact

- Ticketing, Identity, Notification: endpoints, one Ticketing migration, tests, `docs/api.md`, gateway routes.
