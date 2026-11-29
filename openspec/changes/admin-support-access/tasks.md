# Tasks

## 1. Decision and contract

- [x] 1.1 Accept ADR 0008. Add optional `support` to `contracts/identity.organization-access.v1.json`. Run `python3 scripts/ci/verify-service-boundaries.py` for identity, catalog, ticketing and checkin.

## 2. Identity

- [x] 2.1 `V14__organization_support_sessions.sql` and a store adapter with throttled session upsert.
- [x] 2.2 Support access in `scopedAccess` and `access`; `support` in the access response; memberships list for admins; approved-organization check.
- [x] 2.3 Manager checks pass for platform admins, with `SUPPORT_`-prefixed audit rows.
- [x] 2.4 `GET /api/admin/organizations/{id}/support-sessions`.
- [x] 2.5 Tests: admin without membership gets all grants and `support`; admin member gets member grants; unapproved or unknown organization forbidden; STAFF and ORGANIZER unchanged; role removal denies the next check; session insert, extend and throttle; audit prefix on a support invite; session endpoint requires admin.
- [x] 2.6 `GLOSSARY.md` (support access, support session), `docs/api.md`, `scripts/ci/java-suites.json` if a new suite is added.

## 3. Consumers

- [x] 3.1 Catalog, Ticketing and Check-in: one test each that the access response with `support: true` is accepted.

## 4. Web

- [ ] 4.1 Membership type `support`; `RequireOrganizationMembership` and `OrganizationProvider` accept it; `?organization=` deep link selects it.
- [ ] 4.2 Support banner and searchable switcher in organizer mode of `OperationsLayout`; en/vi strings.
- [ ] 4.3 Unit tests for provider selection, banner visibility and deep link.

## 5. Verification

- [ ] 5.1 Identity Maven verify and boundary gates; web lint, test and build.
