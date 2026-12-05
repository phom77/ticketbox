# Admin directory details

## Why

The redesigned Refund requests and Users screens (Stitch `refund_requests`, `users`) show facts the APIs do
not return: who the buyer is and how they paid on a refund request, and when a user last signed in and which
organizations they belong to. Admins otherwise open each order or organization to find out.

## What Changes

- Ticketing `GET /api/admin/refund-requests` rows add `buyerEmail` (nullable, from Identity like the
  orders export), `provider` (payment provider of the order, nullable) and `currency` (`VND`).
- Identity records the time of each successful sign-in on the account (`last_sign_in_at`, new migration) and
  `GET /api/admin/users` rows add `lastSignInAt` (nullable) and `organizations`
  (`[{id, name, role}]` for active memberships, at most 5 per user, plus `organizationCount`).

## Decisions

- No contract or message change; both are additive HTTP fields owned by the serving service.
- Sign-in time is written after the password check, separately from the login result: a failure to write it must not fail the login.
- Admin invitations ("Invite admin" in the mockup) are **not** in this change: creating platform admins is a
  security decision for the product owner.
- KYC, payout status, fee tiers, settlements and report digests in the mockups have no backing and stay out.

## Capabilities

### Modified Capabilities

- `admin-insights`: refund request and user directory details.

## Impact

- Ticketing: refund request admin list query, response DTO, tests, `docs/api.md`.
- Identity: one migration, login service, admin user list query and DTO, tests, `docs/api.md`.
- Web: Refund requests and Users screens (separate changes).
