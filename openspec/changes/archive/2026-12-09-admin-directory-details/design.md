# Design

## Ticketing

`RefundRequestController` admin list keeps its filters and paging. The read projection joins the order for
`provider`; buyer emails come from the existing Identity user-contact port, looked up once per distinct buyer
on the page (at most 100) and left empty after the first failure, as `OrderExportService` does.
`currency` is `VND` until orders store a currency.

## Identity

New migration adds `last_sign_in_at timestamptz null` to the account table. `AuthService.login` updates
it after the password check succeeds; `login` holds no transaction (no connection is held through the password check), so the update takes its own short
transaction with a 500 ms lock timeout and is caught and logged: a write failure or a locked row never fails or delays the login.
The refund list likewise reads rows in a short read-only transaction and asks Identity afterwards, within a 3 s total budget. `AdminUserController` list query selects `last_sign_in_at` and
loads all memberships (memberships have no status) with organization names for the users on the page in one query (no per-user
queries), returning up to 5 per user plus a count.
