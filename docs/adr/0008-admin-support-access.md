# ADR 0008: Admin support access to organization workspaces

- **Status:** Accepted (admin-support-access, approved by the product owner on 2026-11-29)
- **Date:** 2026-11-29

## Context

Organizations own their events (ADR 0002). Every native authoring, scheduling, map, ticket, guest, staff and sales API is under `/api/organizer/**`. Catalog, Ticketing and Check-in authorize those calls by asking Identity's `/internal/split/v1/organization-access/{id}`, and Identity answers only for members. Platform admins therefore cannot create or edit native events, and the admin workspace fell back to the retired legacy concert model. The product owner wants admin concert management to match the organizer flow without a second editor.

## Decision

- **Identity grants support access.** When a current platform admin (`User.Role.ADMIN`) asks for access to an approved organization, Identity answers with every grant (`MEMBERS`, `EVENTS`, `FINANCE`, `ADMISSION`) and `support: true`. Member access is unchanged and takes precedence when an admin is also a member.
- **Admins count as manager under support access**, so manager-only member actions work. Each such action writes an organization audit row with a `SUPPORT_` action prefix.
- **Support sessions are recorded** in a new Identity table: admin, organization, start and last activity. A session is extended while requests continue and closed after 30 minutes without activity. Writes are throttled so access checks do not write on every request.
- **Other services do not change their rules.** They keep asking Identity. The access contract gains an optional `support` flag; consumers may ignore it.
- **The web uses the organizer workspace.** Admins pick any approved organization in a searchable switcher and work under `/organizer/*` with a fixed "Acting as TicketBox support" banner and a link back to `/admin`.
- **Review stays.** Admin changes create the same revisions as organizer changes and go through the release review. An admin may approve their own submission; both actors are already recorded.
- **Organizers are not notified.** Admins see the session record on the admin organization page.

## Consequences

- Admin event management matches the organizer flow, and new organizer features reach admins without extra work.
- A compromised admin account can act in every organization. This is already true for platform operations; the session record and audit rows make it visible.
- Identity writes a small amount of data on access checks. Throttling bounds it to about one write per admin, organization and five minutes.
- Removing an admin's role ends support access on their next request, because services check Identity on every request.
