# Design

## Context

Buyer behaviour is specified in `buyer-discovery`, `buyer-purchase-flow`, `buyer-ticket-wallet`, `buyer-account-access` and `buyer-notification-inbox`, and stays in force. This change is visual and compositional, plus two additive read changes.

## Decisions

- **Separate visual system.** The Audience UI is not part of the Admin/Organizer workspace style. It has its own tokens (`--aud-*` in `src/app/audience.css`, taken from the Stitch mockup Tailwind config, scoped by `html[data-surface='audience']` and `data-theme`), its own fonts (self-hosted Inter and Plus Jakarta Sans) and its own library (`src/components/audience`). Buyer code never imports `components/ui` or uses `--tb-*`, and `components/ui` and `tokens.css` stay workspace-only.
- **Shells stay, skin changes.** `PublicLayout` (strip, cobalt header, segmented search, dark footer), `AuthLayout` and `BookingHeader` (minimal bar) keep their behaviour and follow the mockups.
- **Mockups are followed.** Colour, type, layout and component design come from the mockups. Adapted only where the real workflow, data, accessibility (14px text, 44px targets, focus) or accepted decisions (no fees, lowercase "ticketbox") require it.
- **Money.** One buyer helper wraps `formatMoney(amount, currency)`. Every buyer response with an amount carries `currency` (default `VND` for older payloads). Ticket prices remain VND only; the payment intent check stays.
- **Order fields.** `OrderResponse` for the buyer adds `currency`, `provider` (null until a payment attempt exists) and `paidAt` (null until paid). Values come from existing order and payment-intent state; no new storage.
- **Event summaries.** `GET /api/v2/events/summaries?ids=<uuid>,...` (public, at most 50 ids, unknown or unpublished ids omitted) returns `id, title, translations, posterUrl, segment, primaryGenre`. The web client batches the distinct event ids of a page of orders, tickets or transfers and caches by id. Pages without a poster use PosterFallback.
- **Seeds.** `scripts/seed/buyer.mjs` uses the public, organizer and admin APIs, and local SQL only where no API exists (as `bulk.mjs`), to create: paused sales, a postponed event, sold out, pending and received transfers, a failed payment, an awaiting-payment order, an expired order, a waiting room before and after opening, refund requests, every notification type, and generated placeholder posters served by the web image.
- **Sold out.** Ticketing already sends the availability signal and Catalog moves ON_SALE and SOLD_OUT (`contracts/ticketing.performance-availability.v1.json`). The audit finding that it was missing was a stale note; verify it on a real stack and correct the note.

## Risks

- Large visual diff touching shared CSS: migrate by page group, delete legacy rules only in the cleanup PR, keep the colour baseline falling.
- i18n catalog conflicts between parallel page groups: each group adds keys to its own namespace section; lint checks en and vi parity.
- Posters on a real stack: placeholder images only on local stacks; production uses the existing poster upload.
