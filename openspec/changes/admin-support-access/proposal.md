# Admin support access

## Why

Admins cannot create or edit native events. Catalog, Ticketing and Check-in authorize every `/api/organizer/**` call through Identity's organization-access check, which answers for members only. The admin workspace therefore still creates one-date legacy concerts. The product owner wants admin concert management to match the organizer flow ([admin workflow audit](../../../docs/product/admin-workflow-audit.md), decision 1).

## What Changes

- **Identity grants support access** to platform admins on any approved organization: all grants and `support: true` in the organization-access response. Members keep their own grants.
- **Admins count as manager** under support access. Manager-only actions they take are audited with a `SUPPORT_` prefix.
- **Support sessions** are recorded (admin, organization, start, last activity), extended while requests continue, throttled, and listed on the admin organization page through `GET /api/admin/organizations/{id}/support-sessions`.
- **`GET /api/organizations`** returns every approved organization to a platform admin, each marked `support: true` with all grants, so the organizer workspace switcher works.
- **Web:** admins enter `/organizer/*` for any organization through a searchable switcher, see a fixed "Acting as TicketBox support" banner with a link back to `/admin`, and reach it from the admin event pages ("Edit in organizer workspace") and "Create event" (pick an organization, then the organizer wizard).
- **Review stays:** admin submissions use the normal release review; an admin may approve their own submission.

## Capabilities

### New Capabilities

- `admin-support-access`: platform admins act inside an organization's workspace with full grants, visible banner and recorded sessions.

### Modified Capabilities

None. `organizer-access` member rules are unchanged.

## Impact

- **Identity:** `OrganizationService` (scoped access, memberships, manager checks), a support-session store and `V14__organization_support_sessions.sql`, `OrganizationAccessController`, a new admin endpoint, `GLOSSARY.md`, `docs/api.md`.
- **Contracts:** additive optional `support` boolean in `contracts/identity.organization-access.v1.json`.
- **Catalog, Ticketing, Check-in:** no rule changes. Tests confirm the extra field is accepted.
- **Web:** `OrganizationProvider`, the organizer switcher and banner in `OperationsLayout`, admin entry points, en/vi catalogs.
- **Decision:** [ADR 0008](../../../docs/adr/0008-admin-support-access.md).
