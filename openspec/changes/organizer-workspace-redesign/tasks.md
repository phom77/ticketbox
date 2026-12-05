# Tasks

One reviewed PR per item into `redesign/organizer-ui`; a final PR goes into `main` for the product owner to test. Every web PR runs `npm --prefix frontend run lint`, `test` and `build`. Every API PR runs the service `verify` and the boundary gate. No PR adds a fee, commission or payout figure, a hard-coded `$`, or text under 14 px.

## 0. Docs (PR0)

- [x] 0.1 Copy the 17 Organizer mockups to `docs/design/stitch/organizer/`, extend `scripts/design/render-stitch.mjs` and render `docs/design/screens/organizer_*.png`.
- [x] 0.2 Add the Organizer mapping, conflicts and rendering notes to `docs/design/README.md`.
- [x] 0.3 Add this OpenSpec change and validate it with `openspec validate organizer-workspace-redesign --type change --strict`.

## 1. Shell, access and ui patterns (PR1)

- [ ] 1.1 Add `OptionCard` and `SetupChecklist` to `components/ui` and `/admin/design-system`, with ARIA unit tests.
- [ ] 1.2 `OrganizerShell` on `AppShell`: pills, More, organization switcher, support banner, Events and Refunds counts, drawer below 1024 px. Retire `OperationsLayout` organizer mode and the second sidebar.
- [ ] 1.3 `AccessState` pattern: missing grant names the grant and who can grant it; no-organization state with invitation and contact steps and no Apply button; money omitted without `FINANCE`. Tests per grant combination.
- [ ] 1.4 Keep every redirect and deep link (`step`, `show`, `returnTo`). Update i18n (en, vi), colour baseline and tests.

## 2. Seed (PR2)

- [ ] 2.1 `scripts/seed/organizer.mjs` on `bulk.mjs`: organizations, members for each grant combination, no-membership and support-access cases, events in every lifecycle and sales state, every selling model, orders and refund requests, statements, guest lists, invitations.
- [ ] 2.2 Run it against an isolated Compose project and document it in `docs/development.md`.

## 3. Ticketing APIs (PR3)

- [ ] 3.1 `compare=previous` on the organizer sales summary; money omitted without `FINANCE`. Tests for the window, the missing grant and the organization zone.
- [ ] 3.2 `GET /api/organizer/sales/events/progress`: scope, grants, id limit, foreign ids.
- [ ] 3.3 Organizer orders list: `page`, `size`, `from`, `to`, `q`, `totalElements`; filtering before paging; reporting-zone boundaries.
- [ ] 3.4 `GET /api/organizer/manage/orders/export`: `FINANCE`, Admin columns, 10,000 rows, `X-Export-Truncated`. Large-data test.
- [ ] 3.5 `docs/api.md`, gateway routes if needed, `scripts/ci/java-suites.json`, `ArchitectureTest` if packages move.

## 4. Identity, Check-in and Catalog APIs (PR4)

- [ ] 4.1 Identity: member status endpoint refusing the caller and the last active `MEMBERS` member; audit; next-request denial test.
- [ ] 4.2 Check-in: add one guest with the import's validation and duplicate rules; audit; unreleased performance and foreign concert cases.
- [ ] 4.3 Catalog: duplicate event (content, classification, translations, poster, biography, optional performances with shifted times, map, stock pools and ticket types). Tests: shift and DST, independent poster deletion, drafts invisible to Ticketing, past start rejected.
- [ ] 4.4 `docs/api.md`, gateway routes, service `GLOSSARY.md` entries, boundary gate for all three services.

## 5. Dashboard, events list and create step (PR5)

- [ ] 5.1 Dashboard on the design system: KPI cards with comparison (FINANCE for money), on-sale, next seven days, Needs attention, SetupChecklist for new organizations, organization tools. Independent section states.
- [ ] 5.2 Events list: filters with chips, two badges, content-change badge, reviewer reason, sold/capacity, Duplicate event dialog, first-run and filtered-empty states.
- [ ] 5.3 Create step with `Stepper`, `ConfirmDialog` for unsaved changes.

## 6. Event frame, schedule and scheduling dialogs (PR6)

- [ ] 6.1 Event page frame: entity header, stepper, performance switcher, More menu, legacy read-only summary, delete confirmations.
- [ ] 6.2 Schedule and venue step restyled; add several dates, duplicate, apply pricing and venues dialogs on `Dialog`.

## 7. Tickets, map and seat assignment (PR7)

- [ ] 7.1 Ticket setup choice with four `OptionCard`s; tickets and map overview; stock pools and ticket type forms.
- [ ] 7.2 Map starter with `OptionCard`s; map editor chrome (toolbar, properties panel, zone list) with the desktop-first notice under 1024 px.
- [ ] 7.3 Seat assignment chrome and the notice; list routes verified at 390 px.

## 8. Review, live panels, guests and preview (PR8)

- [ ] 8.1 Review and submit with `SetupChecklist`, release `OptionCard`s and publication status.
- [ ] 8.2 Live performance panels and sales controls on `StatTile`, `MeterBar`, `ConfirmDialog`.
- [ ] 8.3 Guests: table, search, Add guest dialog, static CSV template link, locked variant.
- [ ] 8.4 Preview ribbon.

## 9. Orders, order detail and refunds (PR9)

- [ ] 9.1 Orders list on `DataTable` with `DateRangePopover`, `q`, paging and Export (FINANCE).
- [ ] 9.2 Order detail panel on the Admin order-detail pattern.
- [ ] 9.3 Refunds page with the refund effect on net sales and `ConfirmDialog` decline.

## 10. Reports (PR10)

- [ ] 10.1 Sales with `DateRangePopover`, `BarChart` and `LineChart`; Operations, Reconciliation and Statements restyled with `DateRangePopover`.
- [ ] 10.2 Remove `TrendChart` usage and the native date inputs from organizer reports.

## 11. Members and settings (PR11)

- [ ] 11.1 Members: directory, grant editor, invite dialog, pending invitations, active switch, remove confirm. Remove stale "Recipient account ID" strings.
- [ ] 11.2 Settings: profile, statement details, reporting, personal display preferences.

## 12. Cleanup and review (PR12)

- [ ] 12.1 Delete `OperationsLayout` organizer mode, `OrganizerRevenuePage.tsx`, `TrendChart`, organizer-only legacy CSS and orphaned strings; update the colour baseline.
- [ ] 12.2 Combined review against `docs/design/README.md` and screenshots (light and dark, 1440 px and 390 px) of the screens inspected.
- [ ] 12.3 Update `docs/design/README.md` migration status, `docs/api.md` and the affected main specs.

## 13. Final walkthrough

- [ ] 13.1 Real-stack walkthrough in an isolated Compose project with the organizer seed: every screen and state in English and Vietnamese, light and dark, desktop and phone.
- [ ] 13.2 Final PR into `main` for product-owner testing.
