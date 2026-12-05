# Design

## Ticketing

`RefundRequestController` admin list keeps its filters and paging. The read projection joins the order for
`provider`; buyer emails come from the existing Identity user-contact port, looked up once per distinct buyer
on the page (at most 100) and left empty after the first failure, as `OrderExportService` does.
`currency` is `VND` until orders store a currency.

## Identity

New migration adds `last_sign_in_at timestamptz null` to the account table. `AuthService.login` updates
it after the password check succeeds; the update runs in its own short transaction (or is caught and logged)
so a write failure never fails the login. `AdminUserController` list query selects `last_sign_in_at` and
loads active memberships with organization names for the users on the page in one query (no per-user
queries), returning up to 5 per user plus a count.
