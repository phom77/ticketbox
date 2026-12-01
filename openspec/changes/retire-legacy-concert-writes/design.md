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

## Inventory (Catalog and gateway)

Searched `frontend/src` (excluding the five legacy admin pages and their folders), `scripts/e2e`, `scripts/smoke.mjs`, other services and contracts.

### Removed

- `POST /api/{admin,organizer/manage}/concerts/{id}/artist-bio-jobs/compose` and `PUT .../concerts/{id}/artist-bio`: only `AdminArtistBioPage` and the concert workspace called them. `ArtistBioComposerService`, `ArtistBioJobService.publishReviewedBio` and their DTOs are gone.
- `PUT /api/{admin,organizer/manage}/concerts/{id}/category`: only the concert workspace called it. `PerformanceCatalog.setLegacyEventCategory` and `PerformanceStore.legacyEventId` are gone. The GET routes stay.

### Kept, with remaining callers

| Endpoint family | Remaining callers |
| --- | --- |
| `/api/admin/concerts` create, update, status, delete, poster, ticket types (`/api/admin/concerts/{id}/ticket-types`, `/api/admin/ticket-types/{id}`) | `scripts/e2e/{lab,split,catalog-swap,ticketing-swap,organizer-wave1,organization-workspace}`, `performance-admin-navigation.mjs`, which create legacy fixtures through the Admin API |
| `/api/admin/concerts/{id}/publication`, `/decision`, `/hold`, `/publication-queue` | `AdminPublicationQueuePage`, `features/organizations/PublicationPanel`, `scripts/e2e/split.py`, `organization-workspace.mjs` |
| `/api/admin/concerts/{id}/disruption/**` | `EventDisruptionPanel`, `scripts/e2e/split.py` |
| `/api/organizer/manage/concerts` writes and ticket-type writes | `scripts/e2e/split.py` and `organizer-wave1.mjs` assert the 403 from `OrganizerLegacyGuard`; `organization-workspace.mjs` |
| `POST .../concerts/{id}/artist-bio-jobs` (upload) | `scripts/e2e/split.py`, `catalog-swap.py` |
| `GET` concert, ticket-type and category reads, artist-bio job read, retry, apply, delete, list | `LegacyConcertSummary`, `EventBioGenerator`, buyer pages, organizer pages |

The Python and Node E2E fixtures are the blockers for the larger removal. Migrate them to the event and performance API (or seed rows directly), then remove the rest of the Admin and Organizer concert and ticket-type writes, publication, disruption and `OrganizerLegacyGuard` in a follow-up.
