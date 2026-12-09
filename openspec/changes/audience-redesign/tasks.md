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
- [x] 5.3 Purchase: waiting room, ticket selection, checkout, payment result, confirmation.
- [x] 5.4 Wallet and orders: My tickets, ticket detail, transfers, event options, order history and detail, refunds.

## 6. Cleanup and verification

- [x] 6.1 Remove `buyer-theme.css`, dead `app.css` rules, legacy variables; lower the colour baseline; update e2e fixtures.
- [ ] 6.2 Web lint, tests, build; Ticketing and Catalog `verify` and boundary gate.
- [x] 6.3 Full buyer journey on seeded data in an isolated Compose project (anonymous and signed in); screenshots 1440 and 390, light and dark.

## 7. Audience foundation (replaces the workspace-style skin)

- [x] 7.1 Tokens, self-hosted fonts, `components/audience` library, shells re-skinned, workspace coupling removed, docs updated.
- [x] 7.2 Re-skin the discover and access pages on the Audience library.
- [x] 7.3 Re-skin the purchase, wallet and order pages.
  - [x] 7.3b Wallet and account (my tickets, ticket, transfer offer, orders, profile, notifications, event options) follow the Stitch mockups.
  - [x] 7.3a Purchase flow: waiting room, choose tickets, checkout, payment result and booking confirmation follow the Stitch mockups.
- [ ] 7.4 Full buyer journey check on a real stack, light and dark, 1440 and 390.
