# Admin catalog insights

## Why

The redesigned admin dashboard and reports need platform event and concert analytics: how many events are in each
lifecycle state, how many organizations have published, what starts soon, and how creation, publication and
performance starts trend. Ticketing already answers sales and ticket figures (`/api/admin/sales/*`); no API
answers the catalog side.

## What Changes

- Catalog adds `GET /api/admin/insights/catalog?from=&to=&groupBy=day|week` (platform Admin only).
- The gateway routes that exact path to Catalog (the rest of `/api/admin/insights/*` stays with Ticketing).
- The web API client gains `getCatalogInsights` and types. No UI in this change.

## Decisions

- Read-only aggregates over existing tables; no migration, contract or message change. Statuses reuse the SQL of
  the admin event and report directories so counts match their filters.
- No sales, ticket, revenue or fee figures: Ticketing owns them.
- Dates are inclusive `YYYY-MM-DD` in `Asia/Ho_Chi_Minh`, like the sales reports.
- Only series the data can answer are returned: events created, events first published, performances starting.
  Submission and approval counts are not offered because superseded reviews are not a complete history.

## Capabilities

### Modified Capabilities

- `admin-insights`: catalog insights.

## Impact

- Catalog: store port and JDBC adapter, use case, controller, tests, `docs/api.md`, CI suite list.
- Gateway: one route. Web: API client only.
