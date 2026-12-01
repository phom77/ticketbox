# ADR 0009: Canonical admin status, native demo data and business settings

- **Status:** Accepted (admin UX redesign; product owner delegated these decisions on 2026-11-29)
- **Date:** 2026-11-29

## Context

Admin screens computed performance status four different ways, legacy seed concerts had no organization, and every operational value was an environment variable shown with its name on Settings. The product owner asked for one status vocabulary with two badges, native demo data, editable business settings and a plain-language System status, and allowed local data and APIs to change.

## Decision

- **Catalog owns the badges.** One SQL rule set computes lifecycle (Draft, In review, Scheduled, Live, Ended, Cancelled) and sales (Not on sale, On sale, Sold out, Sales closed) at read time with the server clock. Every admin read returns both; the browser no longer derives status. A performance without an end time ends four hours after it starts.
- **Legacy seed data is removed, not converted.** New migrations delete the legacy seed rows in Catalog, Ticketing and Check-in; Identity adds a TicketBox house organization. A seed script creates native demo events through the APIs, so projections are produced by the services. Released migrations stay unchanged.
- **Each service owns its business settings.** A `business_settings` table with an audit table per owning service; configured values stay as defaults; readers resolve per use with a 30-second cache. Changes apply to new orders, sessions and requests. Deployment-only flags (adaptive queue, scheduler intervals, origins, providers, secrets) stay in the environment and appear only as System status checks.

## Consequences

- Admin status is consistent and needs no admin action to age; organizer and buyer views can adopt the same badges later.
- A fresh stack needs the `seed` step for demo events.
- Multiple instances may serve a stale setting for up to 30 seconds after a change.
