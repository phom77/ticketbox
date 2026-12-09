# Proposal

## Why

Admin and Organizer share their own workspace design system. The buyer pages still use the older buyer theme (`app.css`, `buyer-theme.css`, about 680 hard-coded colours), so the product looks like two. The product owner supplied 20 Stitch buyer mockups and asked for every buyer-facing page, in every state, to be redesigned on real data.

## What Changes

- **Redesign of every buyer route** (home, catalogue, event detail, waiting room, ticket selection, checkout, payment result, confirmation, My tickets, ticket detail, transfer offer, event options, account, order history and detail, notifications, sign-in, registration, password recovery, 404) including loading, empty, error, sold out, paused, expired hold, payment failed, cancelled and postponed states, in light and dark, English and Vietnamese.
- **A distinct Audience visual system.** Buyer pages use `--aud-*` tokens and `src/components/audience`, following the Stitch mockups, and are fully decoupled from the workspace style (`--tb-*`, `components/ui`). Missing patterns (ticket pass, result panel, sticky action bar, order summary, poster fallback, auth card) are built in the Audience library. `buyer-theme.css` and the legacy buyer colour variables are removed.
- **Real data end to end.** A buyer seed (`scripts/seed/buyer.mjs`) creates every state the pages show. Test fixtures mirror real response shapes.
- **Two small additive backend changes.** Buyer order responses gain `currency`, `provider` and `paidAt`; every amount a buyer sees carries its currency. Catalog gains a read-only batch endpoint for event summaries so orders, tickets and transfers can show posters.
- **Mockup content dropped** where the product has no model: fees, saved artists, SMS and on-sale alerts, preferred city, wallet passes, per-ticket gate, the Stagepass brand and all invented names, prices and counts. `docs/design/README.md` records what was kept, adapted or dropped per screen.

## Capabilities

### New Capabilities

- `buyer-visual-system` — tokens, shared components, accessibility minimums, theme and language, money formatting.
- `event-summaries` — public batch read of published event summaries.

### Modified Capabilities

- `buyer-account-access` — order detail and history show payment method and paid time from the order.

## Impact

- **Web:** all buyer pages, shells, `components/ui`, i18n catalogs, e2e fixtures, colour baseline.
- **Ticketing:** additive fields on buyer order responses (no migration; `currency` from the payment intent).
- **Catalog:** additive `currency` on buyer-visible prices; new batch endpoint. No migration.
- **Gateway and docs:** `docs/api.md`, route if the batch path is not already covered.
- **Unchanged:** stock, hold, quota, order and payment guarantees, contracts between services, released migrations. The sold-out signal (Ticketing to Catalog) already exists; `docs/development.md` is corrected.
