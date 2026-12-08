# Design

## Badge rules

Computed in Catalog SQL (one shared fragment used by every admin store) at the request time `asOf = now()`:

| lifecycle | rule (first match) |
|---|---|
| CANCELLED | stored status CANCELLED |
| DRAFT / IN_REVIEW / SCHEDULED | stored DRAFT, by latest release review: none or changes requested → DRAFT, submitted → IN_REVIEW, approved with a future publish time → SCHEDULED |
| ENDED | `asOf >= COALESCE(ends_at, starts_at + interval '4 hours')` or stored COMPLETED |
| LIVE | `starts_at <= asOf` |
| SCHEDULED | otherwise (published, not started) |

| sales | rule (first match) |
|---|---|
| NOT_ON_SALE | lifecycle DRAFT, IN_REVIEW or CANCELLED, sales suspended, or `asOf < sale_start_at` |
| SALES_CLOSED | `asOf >= sale_end_at` or lifecycle ENDED |
| SOLD_OUT | stored SOLD_OUT |
| ON_SALE | otherwise |

Event badges: the earliest performance that is not ENDED or CANCELLED; if none, the latest performance.

"On sale now" = sales ON_SALE or SOLD_OUT. "Next 7 days" = lifecycle SCHEDULED or LIVE and `starts_at` within 7 days. Live operations stops computing labels in the browser.

## Demo data

Removing rows, not converting them, avoids hand-building projections (sale configuration, snapshots, digests) in four databases. Deletes run in each owning service, ordered by foreign keys, and only target the seed ids from the released V2 seed migrations. Native data is created by the seed script through the APIs, so Catalog publishes and Ticketing and Check-in receive projections the normal way.

The script is idempotent: it looks up events by title per organization and skips existing ones. Times are relative to the run time so every state stays represented. Orders are paid through the MOCK provider.
