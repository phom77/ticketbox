# API guide

The default gateway is `http://localhost:18091`. Most APIs return an envelope containing `code`, `message` and `data`; health and provider callback responses have their own formats. Protected user requests send `Authorization: Bearer <JWT>`. Organizer access is also scoped to owned concerts.

## Main endpoints

| Area | Method and path | Access |
| --- | --- | --- |
| Health | `GET /api/health` | Public |
| Register / login | `POST /api/auth/register`, `POST /api/auth/login` | Public |
| Current user | `GET /api/auth/me` | Authenticated |
| Profile | `GET`, `PATCH /api/users/me/profile` | Authenticated |
| Catalog | `GET /api/concerts`, `GET /api/concerts/{id}` | Public |
| Availability | `GET /api/concerts/{id}/availability` | Public |
| Queue | `POST /api/queue/concerts/{id}/join`, `GET .../status`, `POST .../leave` | Audience |
| Hold | `POST /api/reservations/concerts/{id}/ticket-types/{typeId}/reserve` | Audience + queue token |
| Release | `POST /api/reservations/concerts/{id}/ticket-types/{typeId}/release` | Audience + queue token |
| Current holds | `GET`, `DELETE /api/reservations/concerts/{id}/holds` | Audience + queue token |
| Create order | `POST /api/orders` | Audience + queue token + idempotency key |
| Recover order | `GET /api/orders/by-idempotency-key` | Audience + idempotency key |
| Orders | `GET /api/orders/my`, `GET /api/orders/{id}`, `DELETE /api/orders/{id}` | Owning audience |
| Initiate / status | `POST /api/payments/{orderId}/initiate`, `GET .../status` | Owning audience |
| Demo payment | `POST /api/mock-payments/{orderId}/success`, `POST .../fail` | Owning audience, dev only |
| Tickets | `GET /api/tickets`, `GET /api/tickets/{id}` | Owning audience |
| Notifications | `GET /api/notifications`, `GET .../unread-count`, `PATCH .../{id}/read` | Authenticated owner |
| Scan / sync | `POST /api/staff/checkins/scan`, `POST .../sync` | Staff |
| Offline dataset | `GET /api/staff/concerts/{id}/checkin-dataset` | Staff |
| Manual guest entry | `POST /api/organizer/manage/concerts/{id}/guest-lists/entries` (`phone`, `fullName`, `category?`, `sponsor?`, `notes?`) returns 201 with the entry; same field rules as an imported CSV row, 409 `error.conflict` when the phone is already listed. CSV template: `/templates/guest-list-template.csv` | Organizer `EVENTS` in the owning organization |
| Organization member status | `PUT /api/organizations/{id}/members/{accountId}/status` (`{active}`, 204) deactivates or reactivates the membership in this organization only: the account, its sessions and its other memberships are untouched, while an inactive membership gets no access here (including the internal organization-access check) and is left out of `GET /api/organizations`. Member lists return `membershipActive` beside the account's `active`. Admin accounts return 404; 409 `error.member.self-deactivation` or `error.member.last-manager` | Organizer `MEMBERS` in the organization, or a platform admin acting as support |
| Guest lookup / attendance | `/api/staff/guestlist/**` | Staff |
| Performance admission | `/api/v2/staff/performances`, `/{id}/overview`, `/tickets`, `/checkins`, `/guests`, `/guests/{guestId}/check-in`, `/scan`, `/sync`, `/checkin-dataset` | `STAFF` account with `ADMISSION` and an active assignment to the performance; used by the scanner and the web staff app (the web app skips dataset and sync) |
| Performance check-in monitoring | `GET /api/organizer/manage/concerts/{id}/checkin-summary` (adds `gates[{gate, checkedIn, latestCheckedAt}]`, `guestsTotal`, `guestsCheckedIn`), `GET /api/organizer/manage/v2/performances/{id}/checkins?page&size` (size up to 50, newest first, no `qrCode` or `deviceId`) | Organizer `EVENTS` in the owning organization |
| Concert management | `/api/admin/concerts/**`, `/api/organizer/manage/concerts/**` | Admin / organizer |
| Sales | `/api/organizer/sales/summary` (`compare=previous` adds `previous`, the preceding period of equal length in the organization's reporting timezone, absent when it starts before the first ledger row; money stays absent without `FINANCE`), `/trend`, `/breakdown`, `/events/progress?eventIds=a,b` (at most 100 ids; `[{eventId, netTickets, capacity?, sellThrough?}]`, all-time net tickets and sellable capacity across the event's performances, no money; unknown or foreign ids are absent), `/on-sale`, `/upcoming`, `/export` | Organizer `EVENTS` or `FINANCE`; money fields and export need `FINANCE` |
| Platform sales | `GET /api/admin/sales/summary`, `/trend`, `/breakdown?by=organization\|event\|provider\|performance`, `/export` (CSV) | Admin; optional `organizationId`, `eventId`, `performanceId`; `from` / `to` in `Asia/Ho_Chi_Minh`; money always included, no fee figures; `no-store`. `summary?compare=previous` adds `previous` (same figures for the preceding period of equal length), omitted when that period starts before the first ledger row |
| Admin insights | `GET /api/admin/insights/sell-through?performanceIds=…` (up to 100; per performance `capacity`, `sold` (net), `held`, `sellThrough`, `soldLast7Days`), `GET /api/admin/insights/payment-health?from&to` (per provider `initiated`, `succeeded`, `failed`, `unknown`, `abandoned`, each `{count, amount}`; orders grouped by the provider of their latest payment attempt created in the period; abandoned = expired unpaid), `GET /api/admin/organizations/stats` (per organization with activity: `liveEvents`, `orders` and `netSales` over the last 30 days; routed to Ticketing, the rest of `/api/admin/organizations` is Identity) | Admin; Ticketing; `no-store` |
| Admin orders | `GET /api/admin/orders?concertId&status&buyerId&provider&from&to&q` (newest first, at most 500; with `page` (zero-based) and `size` (default 20, at most 100) it returns a page object `{content, page, size, totalElements, totalPages}` instead of the list; `from`/`to` inclusive dates in `Asia/Ho_Chi_Minh`; `q` is a reference code prefix), `GET /api/admin/orders/export` (same filters, CSV with a UTF-8 byte order mark: `reference, created_at, paid_at, buyer_email, event, performance, provider, status, tickets, total, currency`; newest first, at most 10,000 rows, and `X-Export-Truncated: true` when more matched; text cells that start with `=`, `+`, `-` or `@` get a leading `'`), `POST /api/admin/orders/{id}/ticket-email` (body `{reason}`, required, at most 500 characters; publishes the order-confirmed notification command again without changing the order or tickets, records the admin and reason in the timeline as `TICKET_EMAIL_RESENT`, and answers 202 `{requestedAt}`; 409 `error.order.tickets-not-resendable` unless the order is paid with a valid ticket, 429 `error.order.resend-too-soon` within two minutes of the last resend, 503 `error.order.notifications-unavailable` when Ticketing runs with embedded notifications), `GET /api/admin/orders/{id}` (adds `paidAt`, `provider`, `buyerId`; the list, page and detail also carry `currency`, the ISO 4217 code, `VND` today), `GET /api/admin/orders/{id}/timeline` (oldest first `[{at, kind, detail?, actor?}]` merging order events, ticket issuance, ticket status changes, refund cases from Payment and email delivery from Notification; an unavailable remote source is left out) | Admin |
| Ticket status | `PATCH /api/admin/tickets/{id}/status` body `{status, reason}`: the reason is required (max 500 characters) and recorded in `ticket_status_changes` with the admin and the previous status. Organizer changes are recorded without a required reason | Admin / organizer |
| Organization profile | `GET/PUT /api/organizations/{id}/profile`, `PUT .../profile/statement-details`, `PUT/DELETE .../profile/logo`, `GET /api/admin/organizations/{id}/profile` | Active member reads; `MEMBERS` edits profile, logo and timezone; `MEMBERS` or `FINANCE` edits statement details |
| Settlement statements | `/api/organizer/statements` (`/eligible`, `/{id}`, `/{id}/download?format=pdf\|csv`) | Organizer `FINANCE` |
| Revenue (deprecated) | `/api/organizer/concerts/{id}/revenue-summary`, `.../zone-revenue`, `.../sales-trend` | Owning organizer, completed concert. Replaced by Sales, removed in the next release |
| User management | `/api/admin/users/**`; `GET /api/admin/users?q&role&active&page&size`: without filters it lists staff accounts, `role` selects any single role, and `q` (name, email or phone, case-insensitive substring) without a role searches every role so a buyer can be found; `GET /api/admin/users/{id}` reads any account; user rows carry `lastSignInAt` (time of the latest successful sign-in, omitted until the account signs in; a failure to store it never fails the sign-in), and list rows add `organizations` (`[{id, name, role}]`, at most 5, by organization name; `role` is `MANAGER` with the `MEMBERS` grant, `STAFF` with only `ADMISSION`, else `MEMBER`) and `organizationCount` (all memberships) | Admin |
| Admin refund requests | `GET /api/admin/refund-requests?status&olderThanDays&page&size`; rows add `buyerEmail` (looked up in Identity once per distinct buyer on the page; omitted when Identity cannot answer, and not looked up again after the first failure), `provider` (the order's payment provider, omitted when unknown) and `currency` (`VND` today). The organizer list carries `provider` and `currency` but never `buyerEmail` | Admin |
| Admin organizations | `GET /api/admin/organizations` returns `id`, `name`, `initialManagerId`, `memberCount`, `status` (`ACTIVE` when a member account is active, else `INACTIVE`), `createdAt` | Admin |
| Admin notifications | `GET /api/admin/notifications?status&channel&type&referenceId&page&size`; rows add `attempts`, `lastError`, `referenceId` | Admin |
| Business settings | `GET /api/admin/business-settings/{ticketing\|notification\|catalog}`, `PUT /api/admin/business-settings/{service}/{key}` body `{value}` | Admin; `data` is a list of `{key, value, default, unit, min, max, updatedBy, updatedAt}` (text settings carry `rule` and `maxLength` instead of range). Ticketing: `order.unpaidExpiry` (5-60 min), `queue.shoppingSession` (5-30 min), `queue.openBefore` (0-24 h), `queue.admissionCapacity` (1-500), `queue.globalAdmissionCapacity` (1-5000), `refunds.escalationDays` (1-30). Notification: `email.senderName`, `email.senderAddress`. Catalog: `site.supportUrl`, `site.termsUrl` (https, empty clears). A rejected value returns 400 with `details` naming the field and allowed range. Changes apply to new orders, sessions and requests; readers cache for at most 30 seconds; every change is audited; `no-store` |
| Site settings | `GET /api/catalog/site-settings` | Public; `{supportUrl, termsUrl}`, null when unset |
| Sales permission | `GET/PUT /api/admin/organizations/{id}/sales-permission` body `{enabled}` | Admin; Catalog; `{organizationId, enabled, effective, updatedBy, updatedAt}`. `effective` also counts the deployment-wide fixture override |
| System status | `GET /api/admin/system-status/{identity\|catalog\|notification\|payment}` | Admin; `data` is `{service, checks[{code, state}]}`, state `OK`, `NOT_CONFIGURED` or `DEGRADED`, never env names, hosts or secrets. `payment` is served by Ticketing from the Payment provider list |
| Payment review | `/api/admin/payment-workflows/**` | Admin |

The controllers in each module's `web/` package define the full route and validation details. Service-level contracts are in [`contracts/`](../contracts/).

## Guided scheduling and sales controls

Organizer routes below `/api/organizer/manage/v2` need the events grant of the selected organization.

- `POST /events/{id}/performances/bulk` creates up to 30 draft performances in one transaction (`startsAt[]`, and either `sourcePerformanceId` to copy a setup or `venueSpaceId`, `timezone`, `durationMinutes`, `doorsBeforeMinutes`, optional `saleStartAt`). A past or repeated start refuses all of them with 422 and names the dates.
- `POST /api/organizer/manage/v2/events/{id}/duplicate` (`title`, `firstStartsAt?`, `includePerformances`; `EVENTS` grant) creates a new draft event from the live content of a native event (description, classification, translations, age rating, refund policy, artist biography text and a separate copy of the poster, never a pending revision). With `includePerformances`, `firstStartsAt` (in the future) is required and every non-cancelled performance is copied as a draft with the routine below, keeping its offset from the earliest one. Nothing is published. Legacy-concert events return 400 `error.event.duplicate-legacy`.
- `POST /performances/{id}/duplicate` (`startsAt`) creates a draft copy of any native performance with the same space, map draft, stock pools and ticket types (new ids). Times and sale windows shift by the start offset; a shifted sale start in the past stays empty.
- `POST /performances/{id}/sale/apply` (`targets[{performanceId, expectedSaleVersion}]`) copies ticket types and prices to draft performances of the same event with identical stock pools, all or none.
- `PUT /venues/{id}` (`expectedVersion`, name, address, city, timezone, capacityHint), `POST /venues/{id}/spaces` and `PUT /venues/{id}/spaces/{space}`. Name and address changes return 409 `error.venue.in-use` while a released or in-review performance uses the venue.
- `POST /performances/{id}/publication` accepts `releaseMode` (`SCHEDULED`, default, with `publishAt`, or `ON_APPROVAL` without it). Approving an `ON_APPROVAL` review records the approval time and is refused with `error.performance.release-window` once the sale has started.
- `GET /performances/{id}/sales`, `POST /performances/{id}/sales/pause` (`actionId`, `reason`) and `POST /performances/{id}/sales/resume` (`pauseId`) pause and resume sales through the sale-suspension publication path. Pausing is refused (`error.performance.sales-control-closed`) from the doors-open time (`doorsOpenAt`, else `startsAt`); a pause still open then is resumed automatically by Catalog (audited as `SALES_RESUMED_AT_DOORS`) so Check-in admission is not blocked.
- `GET|POST /performances/{id}/disruption-requests` and `POST .../{requestId}/withdraw` send and manage cancel or postpone requests (`kind`, `reason`, proposed schedule, `alsoPause`).
- Admin: `GET /api/admin/v2/performance-disruption-requests?state=`, `GET .../{id}` and `POST .../{id}/decline` (`reason`). Accepting a request is `POST /api/admin/v2/performances/{id}/disruption` with the additive `requestId`, which also lets a disruption take over an open organizer pause. `requestId` is optional: when present it must name an open request of that performance, the request is marked accepted in the same transaction, and the confirmation is rolled back if the request was closed concurrently (for example declined).

## Organizer sales

`/api/organizer/sales/*` take the `X-Organization-Id` header and `from` / `to` dates (inclusive, in the reporting timezone). `eventId` or `performanceId` narrows the scope, and another organization's id returns 404. A period is at most 1096 days. `trend?groupBy=hour|day|week` allows up to 7, 366 and 1096 days (default by length). `breakdown?by=performance|offer`; `by=offer` needs an event or performance. Figures come from the sales ledger: sales count on the payment date and refunds on the refund confirmation date (ADR 0005). Responses state `timezone` and `provisional` (some performance has not ended). `grossSales`, `refunds` and `netSales` are present only for callers with `FINANCE`; `export?format=csv|pdf` requires `FINANCE`. `GET /on-sale` and `GET /upcoming?days=7` list performances with all-time net tickets, capacity and sell-through.

USD display (reports only; stored amounts stay VND). A platform administrator sets the rate with `POST /api/admin/exchange-rates/usd` (`{vndPerUsd, effectiveFrom}`, 1 to 1,000,000 with at most two decimals; rows are appended, never edited) and reads the current rate and history with `GET /api/admin/exchange-rates/usd`. Organizers with `EVENTS` or `FINANCE` read the rate in force today from `GET /api/organizer/exchange-rate/usd` (`data` is null when none is set). Organizations that choose USD see converted amounts labelled with the rate and date; `sales/export` accepts `currency=USD` to add USD columns beside the VND ones (400 `error.exchange-rate.missing` without a rate). Settlement statements stay in VND.

Reconciliation reports accept an optional `after` cursor (the previous page's `next`) to page by key instead of by offset.

## Organization profile and settlement statements

Identity owns the organization profile (ADR 0007). `GET /api/organizations/{id}/profile` returns the display name (read-only), contacts, statement details, logo URL, `reportingTimezone`, `reportingCurrency` (`VND` or `USD`, the report display currency; the optional `reportingCurrency` of a profile write keeps the current value when omitted), `version` and the caller's `canEditProfile` and `canEditStatementDetails`; another organization's id returns 404. Writes send the `version` they read and answer 409 with the current profile when it is stale; the logo goes up as multipart `file` plus `version` (JPEG, PNG or WebP, at most 2 MB, at least 128 by 128 pixels; 503 when image storage is not configured). Other services read `GET /internal/split/v1/organizations/{id}/profile` (`identity.organization-profile.v1`), and `identity.organization-access.v1` carries an optional `reportingTimezone` that Ticketing uses for organization and event scoped sales reports (fallback `Asia/Ho_Chi_Minh`; a single native performance keeps its own timezone).

Ticketing issues settlement statements for final performances and events. `GET /api/organizer/statements/eligible` lists scopes ready for a statement; `POST /api/organizer/statements` with `{scopeType, scopeId, expectedRevision}` issues or re-issues (0 for the first issue; a stale revision or an up-to-date statement returns 409 with the current statement; 409 `error.statement.not-ended` or `refunds-pending` when the scope is not final; 503 when Identity cannot be read). A statement is numbered `TBS-yyyy-nnnnnn` (`-R2`, `-R3` for revisions), immutable, and reported `outOfDate` when its scope's ledger rows or verified reconciliation records differ from the fingerprint stored at issue (rows that commit later always count), and `detailsChanged` when the organization's statement details differ from the snapshot; either allows a re-issue. `GET /api/organizer/reconciliation` accepts `eventId` to show the orders of every performance of one event. `GET .../{id}/download?format=pdf|csv` serves the stored PDF or a CSV of the stored rows. Statements show net sales with a platform fee of 0 VND and are not invoices or payouts.

## Purchase requests

The hold body is `{ "quantity": 1 }`. Order creation snapshots server-side prices and accepts:

```json
{
  "concertId": "<concert UUID>",
  "items": [{ "ticketTypeId": "<ticket-type UUID>", "quantity": 1 }]
}
```

Send `Queue-Access-Token` on hold/order mutations and `Idempotency-Key` on order creation. Keep the same key when recovering a lost response. Duplicate creation can return 409; use the authenticated key lookup to find the committed order.

Initiation accepts `{ "provider": "MOCK" }` (or `MOMO` / `VNPAY`). Remote dispatch can return pending/202 before a payment URL exists; poll status until the attempt is ready or terminal. The frontend return URL is not proof of payment: provider verification and Core settlement determine whether tickets are issued.

## Order and ticket references

Ticketing responses include a persisted `referenceCode` for each order (`DH-…`) and issued ticket (`VE-…`). Use this code in customer-visible text. Keep using `id` for existing route and API parameters, payment recovery, and admission data.

`GET /api/organizer/manage/orders` (organizer, `FINANCE`) takes `concertId`, `status`, `from`, `to` (inclusive dates in the organization's reporting timezone), `q` (reference code prefix), `page` and `size`: without `page` and filters it returns the plain list, with filters alone the filtered list (newest first, at most 500), and with `page` the admin page object `{content, page, size, totalElements, totalPages}`. `GET /api/organizer/manage/orders/export` takes the same filters and returns the admin CSV columns for the organization's orders (at most 10,000 rows, `X-Export-Truncated`, `Cache-Control: no-store`).

`GET /api/admin/orders/support` and `GET /api/organizer/manage/orders/support` accept one exact `referenceCode`, matched case-insensitively. Existing searches by `orderId`, `buyerEmail`, and `transactionRef` remain available. Organizer search continues to require FINANCE and applies the organization scope before pagination.

Notification commands can carry `orderReference`. Ticket snapshots can carry `reference_code` and `ticket_type_name`, exposed as `referenceCode` and `ticketTypeName` to staff clients when available. These display fields are optional when reading older messages or scanner data. Scan and offline sync continue to validate the existing QR payload.

## Realtime and callbacks

- STOMP over WebSocket endpoint: `/ws`; send the JWT in CONNECT headers.
- Public queue snapshots: `/topic/queue/concerts/{id}`.
- Private admission updates: `/user/queue/concerts/{id}`.
- VNPAY callback: `GET /api/payments/webhooks/vnpay`.
- MoMo callback: `POST /api/payments/webhooks/momo`.
- Internal intent/result APIs require service tokens and are blocked at the public gateway.

401 means authentication is missing/invalid; 403 means the role or ownership check failed. Stock conflicts and duplicate commands can return 409. Rate/dependency failures can return 429/503 and a retry hint. Clients should preserve command identity during recovery instead of generating new payment requests.

## Concert translations

Public concert summaries and details can include a `translations` object keyed by language (`vi` or `en`). Each entry contains the organizer's title and description for that language. The existing `title` and `description` fields provide fallback values. Detail and management responses also expose `original` for text saved without a language.

Concert create and update requests accept optional `translations` and `original`. Supplying a language replaces its title and description. A null entry or two blank fields removes it. Omitted languages keep their stored values. Supply an `original` object with both fields blank to clear the unlabelled text. At least one title must remain and each title has a 500-character limit. Requests using the existing top-level fields update the original and preserve saved translations. Catalog keeps the usual concert access and publication rules.

New events require publication review. Submit a draft to `POST /api/organizer/manage/concerts/{id}/publication` or the corresponding Admin route with an explicit offset-aware `publishAt`. TicketBox displays both the release and sale times in ICT. Platform Admin reviews the current revision under `/api/admin/concerts/{id}/publication/decision` and can place a hold under `/api/admin/concerts/{id}/publication/hold`. Admin lists the review queue at `/api/admin/concerts/publication-queue`. Review and technical readiness are observable from the concert publication endpoint. If Ticketing is unavailable at the scheduled time, Catalog retries while the approved window is still eligible. A missed schedule needs resubmission. Keep the current paid-order disruption and support flows for an active sale.

Admin creates partner application links under `/api/admin/organizations/applications`. Identity provisions an Organizer after approval, and Notification emails the activation link to the work email. Organization managers invite one or more employees under `/api/organizations/{id}/invitations/email`. Migrate existing buyer-role grants from the organization's Admin detail by inviting a verified work address. The buyer account and its order history stay attached to the original identity.

`GET /api/organizations/{id}/admission-staff` requires EVENTS in the selected organization. It returns account ID, name and email for active staff with ADMISSION in that organization. Use the name and email as picker labels. The account ID remains the input to the existing performance assignment API.

Platform admins have support access to every approved organization (ADR 0008): `GET /internal/split/v1/organization-access/{id}` returns all grants with `support: true` when the admin is not a member, and `GET /api/organizations` lists every approved organization for them with `support: true` and all grants. Identity member and invitation endpoints treat the admin as manager and audit those actions with a `SUPPORT_` prefix (for example `SUPPORT_INVITED`). Identity records support sessions when an organizer request is authorized, and `GET /api/admin/organizations/{id}/support-sessions?page&size` lists them newest first with admin name and email. The organization profile endpoints still require membership; admins read profiles under `/api/admin/organizations/{id}/profile`.

Platform admins can recover an organization without an active manager via `PUT /api/admin/organizations/{id}/manager` with the replacement organizer's `email`. Integrations may continue to send `accountId`. Send exactly one of the two fields.

## Performance purchase v2

| Method and path | Access |
| --- | --- |
| `GET /api/v2/events`, `GET /api/v2/events/{eventId}` | Public published schedule |
| `GET /api/v2/events/discovery` | Public event cards across legacy and native listings |
| `GET /api/v2/performances/{id}/layout`, `GET .../layout/sections/{sectionId}` | Public published geometry |
| `GET /api/v2/performances/{id}/availability`, `GET .../availability/sections/{sectionId}` | Public sellable groups and available seats |
| `PUT`, `GET`, `DELETE /api/v2/performances/{id}/hold` | Buyer with a queue token for that performance |
| `POST /api/v2/performances/{id}/orders` | Buyer with a queue token and idempotency key |
| `/api/organizer/manage/v2/events/**`, `.../venues/**`, `.../performances/**` | Organizer with matching grants and organization |
| `/api/v2/staff/performances/**` | Active staff with organization access and performance assignment |

Discovery accepts `q` (up to 160 characters after trimming), `date` (`today`, `weekend`, `next-30`, or `custom`), `status` (`on-sale`, `upcoming`, `sold-out`, or `closed`), and `sort` (`sale-start`, otherwise event date when omitted). With `date=custom`, either or both of `from` and `to` may be supplied as inclusive `YYYY-MM-DD` dates. Date filters use `Asia/Ho_Chi_Minh`. Search matches the event title, translated titles and venue with or without Vietnamese accents. With no keyword, date or status filter, discovery lists future events. Pagination starts at `page=0` and defaults to `size=24`, bounded to 1–100. Invalid filters return HTTP 400.

The response counts matching public events before paging and returns one card per event. The card uses a performance that matches all filters and comes first in the selected order. For legacy concerts `id` identifies the concert and `eventId` is null. For native events `id` identifies the performance and `eventId` identifies its event. The card returns the raw sale `status`, `salesSuspended`, `title`, `venueName`, `eventDate`, `saleStartAt`, `saleEndAt`, `posterUrl`, and available `translations`.

Availability returns each offer with `id`, `name`, `price`, `active` and, when the organizer set them, `description` (up to 500 characters) and `minPerOrder` (1 to 100, 1 when absent). A hold update that gives an offer a positive quantity, or number of seats, below its `minPerOrder` returns 400 `error.performance.offer-min-quantity` before any stock change and leaves the previous hold as it was. Removing the offer (quantity 0) is always allowed, and a hold that already exists keeps its lines after the organizer raises the minimum until the buyer changes that offer. Organizers set both fields on a sale offer in `PUT /api/organizer/manage/v2/performances/{id}/sale`; a minimum above the performance's per-account limit or the capacity of a general-admission pool returns 400. Catalog publishes them in the sale snapshot as optional `offer.description` and `offer.minPerOrder`.

Use the existing queue endpoints with the performance ID. The hold command replaces the basket and sends its last confirmed `holdVersion` and the map's `layoutVersion`. A basket can select GA quantity by offer ID and assigned seats by offer and seat IDs. Use the returned hold version to create the order. The resulting order ID works with existing payment, recovery and ticket endpoints. The API returns 401 for missing authentication, 403 for failed scope or shopping-session permission, and 409 for stale versions, an unavailable seat or a conflicting idempotency key. Reload availability and confirm the current hold after a conflict. Keep the order request key when recovering an ambiguous result.

Before publication, `PUT /api/organizer/manage/v2/events/{eventId}` updates the event details and `PUT /api/organizer/manage/v2/performances/{id}/schedule` updates an individual schedule. Each route takes the same fields as its create request and the last `draftVersion` as `expectedDraftVersion`. The organizer submits `POST /api/organizer/manage/v2/performances/{id}/publication` with `expectedEventDraftVersion`, `expectedScheduleDraftVersion`, `expectedSaleVersion`, `expectedLayoutVersion` and an explicit `publishAt` at or before the performance sale start. A stale version returns 409. Platform Admin reads the submitted version and its offer terms at `GET /api/admin/v2/performance-reviews` and decides at `POST /api/admin/v2/performance-reviews/{id}` with the revision ID and action. Approval schedules release. Catalog issues the activation snapshot at the approved time. The matching Ticketing acknowledgment makes the performance discoverable when its listing is public.

## Event content, revisions and drafts

Native events carry buyer content: `posterUrl`, `translations` (`vi` and `en` title and description), `artistBio`, `ageRating` (`ALL`, `13+`, `16+`, `18+`) and `refundPolicy` (up to 2,000 characters). `GET /api/v2/events/{eventId}`, discovery cards and the organizer event reads return them, falling back to the legacy concert's poster, translations and bio for legacy-linked events (an event value wins when set).

| Method and path | Access |
| --- | --- |
| `POST /api/organizer/manage/v2/events`, `PUT .../events/{id}` | Organizer `EVENTS`. Accept the content fields. `PUT` works until a performance is released, with `expectedContentVersion` (the event's `contentVersion`). |
| `PUT`, `DELETE .../events/{id}/poster` | Organizer `EVENTS`. Multipart `file` (JPEG, PNG or WebP). Writes the draft directly, or stages the poster once a performance is released. `expectedVersion` (the event's `contentVersion`) is required while no performance is released; `expectedRevision` (the server revision, unchanged after an approval) when staging. |
| `GET .../events/{id}/content` | The event and its pending revision, if any |
| `PUT .../events/{id}/content-revision` | Stage content of a released event. Body: content fields and `expectedRevision` (0 for none). A stale value returns 409. |
| `POST .../events/{id}/content-revision/submit`, `.../withdraw`, `DELETE .../content-revision` | Submit with `expectedRevision`, take back a submitted revision, or discard a revision that is not in review |
| `GET .../events/{id}/preview?revision=true` | Private buyer-shaped detail with draft performances and the staged revision. `Cache-Control: no-store`. Another organization receives 404. |
| `POST .../events/{id}/artist-bio-jobs` | Multipart PDF. Poll and apply with the existing `/api/organizer/manage/artist-bio-jobs/{jobId}` routes. |
| `DELETE .../performances/{id}`, `DELETE .../events/{id}` | Delete a draft performance, or an event whose performances are all drafts, with `expectedDraftVersion`. Refused (400) when a performance is in review, scheduled, released or legacy-linked. |
| `GET /api/admin/v2/event-content-revisions?state=SUBMITTED` | Platform queue of content revisions |
| `GET /api/admin/v2/event-content-revisions/{eventId}` | Live and proposed content side by side |
| `POST /api/admin/v2/event-content-revisions/{eventId}/decision` | Body `action` (`APPROVE`, `REQUEST_CHANGES`, `REJECT`), `reason` (required unless approving) and the `revision` number. A stale revision returns 409. Repeating a completed decision returns the recorded outcome. |
| `GET /api/admin/v2/events/{id}/preview` | Platform preview of any event |

A revision has the states `DRAFTING`, `SUBMITTED`, `CHANGES_REQUESTED`, `REJECTED` and `APPROVED`. Approval applies the content to the event and bumps its `contentVersion`, never its `draftVersion`, so it never supersedes a performance publication review. When the title changes, every released performance gets a new publication version with the new title. A pending revision does not block releasing another performance.

Organizers cannot create or change legacy concerts: `POST/PUT/DELETE /api/organizer/manage/concerts/**`, ticket type writes, `.../poster` and legacy artist bio uploads return 403 `error.concert.organizer-legacy-read-only`. Reads and guest import still work, and Admin routes are unchanged. Set `TICKETBOX_ORGANIZER_LEGACY_READ_ONLY=false` on Catalog to roll back.

The organizer concert directory `status` accepts `DRAFT`, `IN_REVIEW`, `CHANGES_REQUESTED`, `SCHEDULED`, `ON_SALE`, `SOLD_OUT`, `PAST` and `CANCELLED`. An event matches when any performance has that status. `PREPARING` remains an alias for draft, in review or changes requested. Rows add `status` (the most urgent: changes requested, in review, on sale, scheduled, sold out, draft, past, cancelled), `posterUrl` and `contentChangeInReview`.

Platform administrators can search published native performances with `GET /api/admin/v2/performances`. The optional `query` matches the event title, venue, room or performance ID. Page numbers start at zero and page size ranges from 1 to 100. Active and future dates come first, sorted by start time. Historical dates follow from newest to oldest. `GET /api/admin/v2/performances/{id}` returns the current local schedule, sale status and service acknowledgments. Organizer drafts and legacy concerts are outside this directory. Both routes use the existing platform administrator role and responses are never cached.

Catalog publishes the [performance sale snapshot](../contracts/catalog.performance-sale-snapshot.v2.json) to authenticated Ticketing and Check-in receivers. A version must arrive whole before activation. Repeated equal versions are safe. An equal version with different content is rejected. Offer references and capacity invariants are checked by the receiver in addition to JSON shape. Ticketing tells Catalog when a native performance sells out or has stock again with the [availability signal](../contracts/ticketing.performance-availability.v1.json) (`PUT /internal/split/v1/performances/{id}/availability`, service token, acknowledged with the same `version`). Catalog ignores stale versions and only moves ON_SALE and SOLD_OUT. See also the [purchase command bodies](../contracts/ticketing.performance-purchase.v2.json) and [performance ticket snapshot](../contracts/ticketing.ticket-snapshot.v2.json).

## Operations workspace reads

| Read | Admin GET | Organizer GET |
| --- | --- | --- |
| Concert directory | `/api/admin/v2/events` | `/api/organizer/manage/v2/event-directory` |
| Concert detail | `/api/admin/v2/events/{eventId}` | `/api/organizer/manage/v2/events/{eventId}` (existing contract) |
| Operational report | `/api/admin/v2/operations-report` | `/api/organizer/manage/v2/operations-report` |
| Review directory | `/api/admin/v2/review-directory` | |
| Catalog insights | `/api/admin/insights/catalog` | |
| Native review detail | `/api/admin/v2/performance-reviews/{performanceId}` | |

Catalog checks platform Admin access or the Organizer's `EVENTS` grant for the `X-Organization-Id` header before reading. Admin can filter by `organizationId`. Organizer scope always comes from the authorized header. A conflicting `organizationId` returns 403. An event, performance or legacy concert filter outside that scope returns an empty page. An unavailable Admin detail returns 404. The new responses are private and use `Cache-Control: no-store`.

List responses return `data.content`, `totalElements`, `totalPages`, `number` and `size`. Pagination starts at zero with a default size of 20 and a range of 1–100. `totalElements` counts the full filtered result, including on pages beyond the last result. Dashboards use the same lists with smaller page sizes.

- The concert directory accepts a trimmed `query` of up to 200 characters for a case-insensitive title substring or exact event ID. Optional `status` is `PREPARING` for an event with a draft performance or no performance, or `CHANGES_REQUESTED` for an event with a current decision requesting changes. Each event is counted once and appears in descending creation order, then by ID. `legacyConcertId` links the compatible event to its original concert. Rows include `performanceCount`, `preparing`, `changesRequested`, `nextStartsAt`, `actionPerformanceId` and `changeReason`. Admin detail adds all performances in report row format.
- The operational report accepts `eventId`, `performanceId` and `concertId` (legacy only). Offset-aware ISO timestamps `from` and `to` filter performance starts using an inclusive lower bound and exclusive upper bound. When both bounds are present, the elapsed period must be positive and at most 366 days. An invalid filter returns 400. Rows sort by start time, then ID. They include the event and performance IDs, owner, venue, schedule, timezone, sale status, current publication review state, and each service's acknowledgment of its current snapshot. A null acknowledgment means there is no applicable snapshot. A false acknowledgment means a snapshot exists and is awaiting that service.
- The report's `status` accepts `DRAFT`, `ON_SALE`, `SOLD_OUT`, `CANCELLED` and `COMPLETED`. `ON_SALE_NOW` selects public, discoverable, unsuspended performances in state `ON_SALE` for which the sale window contains `asOf`. The default `asOf` is the query time. `UPCOMING` excludes drafts, cancellations and completed performances. With both bounds omitted, it uses `asOf` through the same local time seven days later in `Asia/Ho_Chi_Minh`. Use explicit bounds or the same `asOf` when opening the report from a dashboard count. `SALES_PAUSED` selects scheduled or live performances whose sales are paused, with no default period.
- Catalog insights (`GET /api/admin/insights/catalog?from&to&groupBy=day|week`, Admin, `no-store`) return `{timezone, from, to, groupBy, generatedAt, eventsByLifecycle, performancesByStatus, totals, series}`. `from` and `to` are inclusive `YYYY-MM-DD` dates in `Asia/Ho_Chi_Minh` (default: the last 30 days; at most 366 days; `groupBy` default `day`; a bad period or value returns 400). `eventsByLifecycle` (each event once, by its directory status) and `performancesByStatus` are current snapshots with every key present: `DRAFT, IN_REVIEW, CHANGES_REQUESTED, SCHEDULED, ON_SALE, SOLD_OUT, PAST, CANCELLED`. `totals` has `events`, `performances`, `organizationsWithPublishedEvent` and `upcomingPerformances{next7Days,next30Days}` (released, not cancelled or completed) and ignores the period. `series` has one zero-filled point per bucket (`bucketStart`; Monday for weeks) with `eventsCreated`, `eventsPublished` (first publication of an event only) and `performancesStarting` (not draft or cancelled). Sales and ticket figures stay in `/api/admin/sales/*`.
- The review directory uses the current record per legacy concert or native performance and excludes superseded revisions. It accepts the report's ID filters and the same `query` as the concert directory. Use `status=ALL` or one of `SUBMITTED` (default), `SCHEDULED`, `CHANGES_REQUESTED`, `REJECTED`, `HELD`, `RELEASED` and `MISSED`. Rows sort by `publishAt`, then revision ID. They expose the revision, model (`LEGACY` or `PERFORMANCE`), linked IDs, title, status, submission time, scheduled release and reason. Use the native review detail above or `/api/admin/concerts/{id}/publication` for decision details.

### Event classification

- `GET /api/v2/classifications` (anonymous, `Cache-Control: public, max-age=3600`): `{segments:[{id, sort, genres:[{id, sort, popular}]}]}` for active rows.
- Organizer event writes (`POST/PUT /api/organizer/manage/v2/events`) and content revisions (`PUT .../events/{id}/content-revision`) accept `segment`, `primaryGenre` and `genres` (up to 3, any segment). Leaving all three out keeps the current classification; blank values clear it on a draft. The deprecated `category` (an old id) is mapped when no classification field is sent. In a revision, `content.classification` is `{segment, primaryGenre, secondaryGenres}`.
- Submitting a performance for release needs a segment and a primary genre (`error.performance.classification-missing`). The check runs at submission only: approval and scheduled release accept the reviewed versions, and released events are not blocked. A revision cannot remove the primary genre of a released event (`error.classification.primary-genre-required`).
- `PUT /api/admin/events/{id}/classification` (platform admin) takes `{segment, primaryGenre, genres, expectedContentVersion}`, works for native and legacy-linked events, is audited, is refused with 409 `error.classification.revision-in-review` while a content revision of the event is SUBMITTED, and re-issues the sale snapshots of released performances when the segment or primary genre changes. `PUT .../concerts/{id}/category` (admin and organizer) and `POST .../concerts/{id}/artist-bio-jobs/compose` and `PUT .../concerts/{id}/artist-bio` were removed; `GET .../concerts/{id}/category` stays.
- Event, card and workspace rows carry `segment`, `primaryGenre` and (events) `genres`; `category` is deprecated and echoes the segment.
- `GET /api/v2/events/discovery` accepts `segment` and `genre` (primary or tag; unknown ids return 400 `error.performance.invalid-discovery-query`); `category` is a deprecated alias. `/facets` returns `{cities, segments:[{id,count}], genres:[{id,segmentId,count}], categories}` counted per event with an upcoming discoverable performance. `/facets?segment=` limits the genre counts to the events of that segment (primary genre or tag, so tags from other segments are included); an unknown segment returns 400.
- `catalog.performance-sale-snapshot.v2` gains optional nullable `segment`, `primaryGenre` and `city`.