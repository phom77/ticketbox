# Design

## Export

`AdminOrderController` gets `GET /export` with the same filter parameters as the list. It reuses the
list query (`OrderService` admin listing) with a 10,000 row cap (fetch 10,001 to detect truncation) and
writes CSV with a `StreamingResponseBody`, like `ReconciliationController.export`: UTF-8 with BOM (Excel
reads Vietnamese names), RFC 4180 quoting, formula-injection guard (prefix `'` when a cell starts with
`= + - @`). Filename `orders-YYYYMMDD.csv`.

## Resend

A use case in the order capability (`application`) loads the order notification view
(`OrderPort.findNotificationViewByOrderId`), checks the order is PAID and has at least one VALID ticket,
checks the last resend time, records the resend, and publishes through the existing
`ConfirmedMessagePublisher` the same `RemoteNotificationRequested` envelope that
`PaymentNotificationPublisher` builds (extract the payload building so both share it), with a fresh UUID as
event id and idempotency key. The resend is stored in a new `order_ticket_email_resends` table (order id,
actor id, reason, requested at; new migration), and `OrderTimelineService` adds an entry of kind
`TICKET_EMAIL_RESENT`. Embedded notification mode returns 409 `NOTIFICATIONS_UNAVAILABLE`.

Request: `{ "reason": "Buyer did not receive the email" }` (required, at most 500 characters).
Response: 202 with `{ "requestedAt": "…" }`.

## Currency

`OrderResponse` gains `currency` with the value `VND` (orders are priced in VND today; a later
multi-currency change will store it per order).
