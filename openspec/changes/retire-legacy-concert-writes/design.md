# Design

## Rule for each endpoint

Remove a legacy endpoint only when no remaining web code, browser fixture, service or contract calls it after the legacy admin screens are gone. Keep it otherwise and list it in this file with the caller. Search the web (`frontend/src`), `scripts/e2e`, `scripts/smoke.mjs` and other services before removing.

Known callers to keep:

- Native guest lists (`PerformanceGuests`) use concert-keyed guest-list and batch-log endpoints with the performance id.
- `EventBioGenerator` reads artist-bio jobs through the shared job endpoints.
- `LegacyConcertSummary` reads legacy ticket types through the organizer scope.
- Buyer pages read `/api/concerts/**`.

## Response for removed endpoints

Removed routes return the framework's 404 or 405. No redirects are needed because no client calls them.

## Tests

Delete tests that only exercise removed endpoints. Keep service-level tests for behavior still used elsewhere (for example the ticket-type service used by sale configuration). Add one HTTP test per removed route family asserting it is gone.

## Seed data

`V2__demo_seed.sql` stays. Legacy seed concerts remain visible read-only in the organizer workspace and in admin lists.
