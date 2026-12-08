# Retire legacy concert writes

## Why

Legacy one-date concerts are seed data only (product owner, 2026-11-29). Organizers already moved to the event and performance model, and admins move to it through support access. The legacy write endpoints and the five admin legacy screens keep the retired model alive ([admin workflow audit](../../../docs/product/admin-workflow-audit.md), decision 4).

## What Changes

- **Remove legacy concert write endpoints** in Catalog for admin and organizer scopes: concert create, update, status, delete, poster upload and removal; legacy ticket-type create, update, status and delete; legacy concert artist-bio compose and apply-to-concert; legacy concert category writes; legacy publication submit, decision and hold, and the legacy publication queue.
- **Keep reads and shared endpoints** that native or buyer flows still call: public `/api/concerts/**`, organizer read of legacy ticket types used by the read-only legacy summary, guest lists and batch logs keyed by concert or performance id (native performances use them), artist-bio job read, retry, delete and list, check-in summary, tickets, orders and reminders, and any disruption route a native flow uses.
- **Gateway:** drop routes that only served removed endpoints.
- **Web:** delete `AdminConcertsPage`, `ConcertWorkspacePage`, `AdminTicketTypesPage`, `AdminGuestImportsPage`, `AdminArtistBioPage`, their sub-folders and API functions; move guest-import components shared with the organizer workspace to `features/guest-lists`; redirect `/admin/concerts`, `/admin/concerts/:id`, `/admin/ticket-types`, `/admin/guests`, `/admin/artist-bio` and `/admin/batch-logs` to `/admin/events`; remove legacy links in the admin event workspace, directory, reports and release queue. Legacy-linked events open the admin event workspace like native ones.
- **Seed data stays.** Released migrations are not edited; legacy rows remain readable.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `operations-workspaces`: admins no longer have legacy concert screens.

## Impact

- **Catalog:** `AdminConcertController`, `OrganizerConcertController`, `AdminTicketTypeController`, `OrganizerTicketTypeController`, `ArtistBioJobController`, `LegacyConcertCategoryController`, `ConcertPublicationReview` callers, unused service methods and tests, `docs/api.md`.
- **Check-in, Ticketing:** none expected; verify.
- **Gateway:** `infra/nginx/gateway.conf`.
- **Web:** `frontend/src/pages/admin`, `frontend/src/api/management`, `App.tsx`, links, en/vi catalogs, browser fixtures that open legacy admin routes.
