# Tasks

## 1. Docs and proposals

- [ ] 1.1 Copy the Stitch audience mockups, render them, record kept/adapted/dropped per screen in `docs/design/README.md`.
- [ ] 1.2 `openspec validate audience-redesign --type change --strict`.

## 2. Backend (additive)

- [x] 2.1 Ticketing: `currency`, `provider`, `paidAt` on buyer order responses, with tests and `docs/api.md`.
- [x] 2.2 Catalog: `currency` on buyer-visible prices; `GET /api/v2/events/summaries` with tests, gateway route if needed, `docs/api.md`.
- [x] 2.3 Verify the sold-out signal on a real stack and correct `docs/development.md`.

## 3. Seed

- [x] 3.1 `scripts/seed/buyer.mjs` for every buyer state, with placeholder posters; document in `docs/development.md`.

## 4. Web foundation

- [x] 4.1 Buyer money helper, summaries client, order and ticket types updated.
- [x] 4.2 New `components/ui` patterns with tests and design-system page; PublicLayout and AuthLayout on tokens.

## 5. Web pages

- [x] 5.1 Discover: home, catalogue, event detail (incl. organizer preview), 404.
- [ ] 5.2 Access: sign-in, registration, recovery, account, notifications. (sign-in, registration, recovery and notifications done; account is in another group.)
- [ ] 5.3 Purchase: waiting room, ticket selection, checkout, payment result, confirmation.
- [x] 5.4 Wallet and orders: My tickets, ticket detail, transfers, event options, order history and detail, refunds.

## 6. Cleanup and verification

- [ ] 6.1 Remove `buyer-theme.css`, dead `app.css` rules, legacy variables; lower the colour baseline; update e2e fixtures.
- [ ] 6.2 Web lint, tests, build; Ticketing and Catalog `verify` and boundary gate.
- [ ] 6.3 Full buyer journey on seeded data in an isolated Compose project (anonymous and signed in); screenshots 1440 and 390, light and dark.
