# Admin order tools

## Why

The redesigned Orders directory and order page (Stitch mockups `orders_directory`, `order_detail`) offer an
orders CSV export and a "Resend tickets" action. Neither exists: support staff can only retry an email
delivery that failed, and cannot send the tickets again when a buyer says the email never arrived or went to
spam. Admin order responses also carry no currency, so the web has to assume VND.

## What Changes

- Ticketing `GET /api/admin/orders/export` streams the orders that match the directory filters
  (`concertId`, `status`, `buyerId`, `provider`, `from`, `to`, `q`) as CSV, newest first, at most
  10,000 rows.
- Ticketing `POST /api/admin/orders/{id}/ticket-email` sends the order's tickets email again for a paid
  order that has valid tickets. It publishes the existing `ticketing.order-confirmed` notification command
  with a new message id, records who asked and why in the order timeline, and refuses a second resend within
  two minutes.
- Admin order list, page and detail responses include `currency` (ISO 4217; `VND` for every order today).

## Decisions

- Resend never re-runs payment completion or ticket issuance: it publishes the notification command only.
  In embedded notification mode (no Notification service) it returns 409 `NOTIFICATIONS_UNAVAILABLE`.
- No contract change: the notification command uses `notification-command-v1` as published today.
- Multi-currency pricing (orders priced in other currencies, provider support) is **not** in this change;
  the `currency` field lets the web stop hardcoding VND first.
- Phone-number order search is not added: phone numbers belong to Identity. The web keeps reference and
  buyer (email lookup) search.

## Capabilities

### Modified Capabilities

- `admin-insights`: admin order directory export, ticket email resend, order currency.

## Impact

- Ticketing only: two endpoints, one Flyway migration (`order_ticket_email_resends`), tests,
  `docs/api.md`. Web: Orders directory export button and order page resend action (separate change).
