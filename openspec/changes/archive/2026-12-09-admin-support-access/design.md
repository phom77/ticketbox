# Design

## Context

- `OrganizationService.scopedAccess(User, UUID)` reads `store.memberAccess` and throws forbidden when the caller has no grants. `access(User, UUID)` does the same for Identity's own organizer endpoints. `requireManager` / `lockAndRequireManager` guard invites, grant changes and member activity. `OrganizerOnboarding.requireManager` guards onboarding-time manager actions.
- `organization_audit` already records organization actions with actor, target, action and grants.
- `GET /api/organizations` returns the caller's memberships; the web `OrganizationProvider` uses it to pick the selected organization and sends `X-Organization-Id`.
- `/organizer` routes allow `ORGANIZER` and `ADMIN` roles but require a membership (`RequireOrganizationMembership`).
- Latest Identity migration: `V13`.

## Decisions

### Access

- A caller with role `ADMIN` and no active membership in an approved organization gets `ScopedAccess(all grants, reportingTimezone, support=true)`. An admin who is a member gets their member grants, `support=false`.
- Organization must exist and be approved; otherwise forbidden as today.
- `access(User, UUID)` follows the same rule, so Identity's organizer endpoints (members, invitations, profile) work in support mode.
- `requireManager` passes for a platform admin. Actions taken that way write an `organization_audit` row whose action is prefixed `SUPPORT_` (for example `SUPPORT_INVITED`).

### Support sessions

`V14__organization_support_sessions.sql`:

| Column | Notes |
|---|---|
| `id` | uuid PK |
| `organization_id` | FK organizations |
| `admin_id` | FK users |
| `started_at`, `last_seen_at` | timestamptz |

Index on `(organization_id, last_seen_at desc)` and `(admin_id, organization_id, last_seen_at desc)`.

- On every support grant, Identity finds the admin's latest session for the organization. If `last_seen_at` is within 30 minutes, it updates `last_seen_at` only when it is older than 5 minutes; otherwise it inserts a new session. The write runs in its own short transaction and a failure is logged, not surfaced, so access checks stay available.
- `GET /api/admin/organizations/{id}/support-sessions?page&size` (platform admin) returns sessions newest first with admin name and email.

### Contract

`identity.organization-access.v1.json` gains optional `support` (boolean, default false). Consumers ignore unknown fields today; add a test per consumer service.

### Memberships list

`memberships(User)` for an admin returns their real memberships plus every other approved organization as `{organizationId, name, grants: all, support: true}`, sorted by name.

### Web

- `OrganizationProvider` keeps the selected organization in storage as today. The membership type gains `support`.
- `OperationsLayout` in organizer mode: when the selected organization has `support`, show a fixed banner "Acting for {organization} as TicketBox support" with "Back to admin". The organization switcher uses the searchable `WorkspaceSelect` when the list is long.
- `RequireOrganizationMembership` accepts support memberships.
- Deep links: `/organizer?organization={id}` selects that organization (used by admin pages). Admin "Create event" opens an organization picker, then `/organizer/events/new?organization={id}`. Admin event pages link to `/organizer/events/{eventId}?organization={ownerId}`.

### Review

No change. The release review already stores submitter and reviewer. Confirm there is no rule rejecting a reviewer who submitted; if one exists, allow it for admins and keep both recorded.

## Risks

- Every admin can act in every organization. Mitigated by the banner, session record and audit prefix.
- Access-check latency: session writes are throttled and isolated.

## Product owner answers (2026-11-29)

All grants including `MEMBERS`; admin counts as manager; work happens in the organizer workspace; sessions recorded in Identity and shown to admins; organizers not notified; admin edits use review with self-approval allowed.
