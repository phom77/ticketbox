# Canonical performance status and native demo data

## Why

Admin screens disagree about the same performance: the events list ages by end time, Live operations by sale end in the browser clock, the dashboard and report trust the stored status forever. The 21 seed concerts are legacy rows without an organization, so the list prints a hard-coded "TicketBox", Live operations hides them and counts differ between screens. The product owner chose two badges (lifecycle and sales) and native demo data owned by organizations (29 November 2026). Local data may be replaced.

## What Changes

- Catalog computes two badges for every performance in one place and returns them from every admin read (`/api/admin/v2/events`, `/performances`, `/operations-report`, event detail):
  - **lifecycle**: `DRAFT`, `IN_REVIEW`, `SCHEDULED`, `LIVE`, `ENDED`, `CANCELLED`;
  - **sales**: `NOT_ON_SALE`, `ON_SALE`, `SOLD_OUT`, `SALES_CLOSED`.
  An event carries the badges of its most relevant performance. The dashboard counts and lists use the same rules.
- Lifecycle ages by time with the server clock; no admin action is needed to end a performance.
- Identity adds a **TicketBox** house organization (fixed id) through a new migration.
- New migrations in Catalog, Ticketing and Check-in delete the legacy seed concerts and everything keyed to them (ticket types, inventory, orders, tickets, ledger rows, check-in rows). Released migrations are not edited.
- `scripts/seed/demo.mjs` creates a native demo catalogue through the public and organizer APIs: the house organization and the seeded partner organizations get events covering every lifecycle and sales state, with mock-paid orders, issued tickets, a refund request and a pending release. `docker compose` gets a one-shot `seed` service (profile `demo`) and `docs/development.md` documents it.
- The web stops special-casing legacy concerts in Admin (no "TicketBox" fallback, no legacy labels).

## Capabilities

### New Capabilities

- `admin-performance-status`: canonical lifecycle and sales badges for admin reads.
- `native-demo-data`: native demo catalogue with a house organization; no legacy seed rows.

## Impact

- Catalog: status function, admin read DTOs, migration removing legacy seed rows; tests.
- Ticketing, Check-in: migrations removing legacy seed rows.
- Identity: house organization migration.
- Scripts: `scripts/seed/demo.mjs`, compose `seed` service, docs.
- Web: badge components consume the new fields.
