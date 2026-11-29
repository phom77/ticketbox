# Design

- **Previous period.** The same indexed `sales_ledger` range query runs twice; `previous` is null when the period starts before the first ledger row.
- **Sell-through.** Capacity uses the existing `capacities()` logic; held comes from `performance_groups.held` or held seats; velocity is ledger SALE quantity minus REFUND over the last 7 days. At most 100 ids per call.
- **Payment health.** Counts orders by `payment_provider` and final status in the period: PAID → succeeded, PAYMENT_FAILED → failed, intents in UNKNOWN or reconciliation required → unknown, EXPIRED after payment initiation → abandoned.
- **Timeline.** Ordered list of `{at, kind, detail, actor?}` from `order_events`, `tickets.issued_at`, `ticket_status_changes`, payment refund cases (via the existing payment client) and the notification delivery status already used by order support.
- **Buyer.** Ticketing returns `buyerId`; the web loads the buyer from Identity admin users. Email or phone search resolves users in Identity first, then filters orders by `buyerId`.
