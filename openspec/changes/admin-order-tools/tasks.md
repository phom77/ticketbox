# Tasks

- [ ] 1.1 Ticketing: `GET /api/admin/orders/export` (CSV, filters, 10,000 cap, truncation header); tests.
- [ ] 1.2 Ticketing: ticket email resend use case, migration, timeline entry, endpoint, error codes; tests.
- [ ] 1.3 Ticketing: `currency` on admin order responses; tests.
- [ ] 1.4 `docs/api.md`; Ticketing Maven verify; boundary gate.
- [x] 2.1 Web: Orders directory export, order page resend dialog, money via `formatMoney(amount, currency)`. (Orders part done on `feat/admin-ui-orders`; the event pages are in another branch.)
