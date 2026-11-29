# Admin workflow audit and redesign

Audit of the Admin workspace (`/admin/*`) on 29 November 2026, after the organizer redesign merged (PR #27). It applies the [organizer and concert UX feedback](organizer-concert-ux-feedback.md) to admin work. The product owner answered the open questions on the same day; their decisions are recorded below.

## Findings

| Area | Today | Problem |
|---|---|---|
| Concert create and edit | "Create for organization" opens the legacy one-date dialog (`POST /api/admin/concerts`). Native events open a read-only status card; legacy-linked events redirect to the six-tab legacy workspace. | Admins keep creating legacy concerts and cannot edit native events. Every native authoring API is under `/api/organizer/**` and Identity grants organization access to members only. |
| Orphan legacy pages | `/admin/concerts`, `/ticket-types`, `/guests`, `/artist-bio` are outside the sidebar. | They duplicate the legacy workspace tabs and pick from legacy concerts. |
| Overview | Three pending releases, on-sale and next-7-days counts, four support counters. | No ages, no refund or schedule requests, no sales, and the main action is the legacy create. |
| Review queue | Releases and content changes, search and status filter. | No buyer preview or change comparison in the queue, no oldest-first view; schedule requests live in Live operations. |
| Live operations | Performance list, pause/resume/postpone/cancel with impact preview, requests tab. | Its own header, search and tabs duplicate `.ops-*`. No status filters, sales pace or check-in progress. |
| Orders | One 933-line page with Orders and Tickets tabs and support queues. | The Tickets tab picks legacy concerts. The platform refund-request fallback (`/api/admin/refund-requests`) has no screen. |
| Reports | Operations and reconciliation views. | No platform sales: the sales report is organizer-scoped. |
| Organizations | One long page for applications, organizations, members, invites and migration. | No directory, search or organization detail. |
| Users, Notifications, Settings | Users and Notifications are reachable only through Settings. | Hidden pages, no search, the reminder picker lists legacy concerts. |
| Visual system | `admin-*`, `performance-ops-*` and `.ops-*` mixed; inline notices; no ActionMenu. | Inconsistent with the organizer workspace baseline. |

## Product decisions (29 November 2026)

1. **Parity through support access.** A platform admin gets every organization grant, including `MEMBERS`, on any approved organization, and counts as its manager. Admins work in the organizer workspace (`/organizer/*`) with an organization switcher and a fixed "Acting as TicketBox support" banner. Support sessions are recorded in Identity and shown on the admin organization page. Organizers are not notified. See [ADR 0008](../adr/0008-admin-support-access.md).
2. **Admin edits use the normal revision and review flow.** An admin may approve their own submission; the reviewer and submitter are recorded.
3. **TicketBox's own events** belong to a "TicketBox" house organization created through onboarding. No ownerless native events.
4. **Legacy concerts are seed data.** Remove all legacy admin screens now, and remove legacy write endpoints. Released seed migrations stay unchanged.
5. **Platform sales:** gross, refunds and net by organization, event and payment provider, with a trend and CSV export. No fee or commission figures.

## Target admin navigation

```
Overview
Events        All events · Create event · Review queue · Live operations
Orders        Orders · Support queues · Refund requests
Reports       Sales · Operations · Reconciliation
Organizations
Platform      Users · Notifications · Settings
```

## Screen decisions

| Screen | Decision | Target |
|---|---|---|
| Overview | Redesign | Action queues with counts and oldest age (releases, content changes, schedule requests, escalated refund requests, unknown payments, missing tickets, failed emails), a live strip, platform sales, and "Create event for an organization". |
| All events | Keep, align | Organization and status filters, row actions, owner shown, open in support mode. |
| Create event | Add | Pick an organization, then the organizer creation wizard in support mode. |
| Event workspace | Redesign | Admin summary (owner, review, sync health, links) with "Edit in organizer workspace" in support mode. |
| Legacy concert pages (`AdminConcertsPage`, `ConcertWorkspacePage`, `AdminTicketTypesPage`, `AdminGuestImportsPage`, `AdminArtistBioPage`) | Remove | Old URLs redirect to `/admin/events`. |
| Review queue | Redesign, merge | Releases, content changes and schedule requests as tabs; age and organization columns; preview link; oldest first. |
| Live operations | Redesign | Shared toolbar and controls, status filters, row actions, existing impact preview and confirmation. |
| Orders | Redesign | Split the page; native performance filters; ticket changes inside order detail. |
| Support queues | Keep, align | Four queue types as tabs with counts. |
| Refund requests | Add | Platform fallback list with "waiting longer than" filter, approve and reject with note. |
| Reports | Redesign | Platform Sales view; Operations and Reconciliation aligned. |
| Organizations | Redesign | Applications, searchable directory, organization detail with members, support sessions and "Open workspace as support". |
| Users | Align | Search, role and status filters, confirmed role changes. |
| Notifications | Align | Failed filter, retry, native performance picker for reminders. |
| Settings | Reduce | Exchange rate. |

## Roadmap

All work lands on `feat/admin-workspace`; the final PR into `main` is the product owner's.

- **admin-support-access** (OpenSpec, Identity and web, Opus review).
- **admin-platform-sales** (OpenSpec, Ticketing and web).
- **retire-legacy-concert-writes** (OpenSpec, Catalog, gateway and web).
- **Admin workspace UI** (no OpenSpec): navigation, legacy screen removal, operations screens.
