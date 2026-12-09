# Architecture

The default deployment runs six independently built applications with separate PostgreSQL instances. Each service owns its Java code, tests and Flyway resources under its own directory.

| Directory | Responsibilities |
| --- | --- |
| `services/identity` | Accounts, profiles, authentication and JWT issuance |
| `services/catalog` | Concerts, ticket types, sale configuration and artist biographies |
| `services/checkin` | Ticket projection, admission ledger, offline sync and guest-list CSV |
| `services/ticketing` | Waiting room, stock, checkout, issuance and revenue reports |
| `services/payment` | Provider attempts, callback verification and payment result delivery |
| `services/notification` | Notification intake and delivery |

The root Maven reactor verifies the six applications. Docker Compose builds each image from the matching service directory. The services exchange HTTP payloads and messages through versioned contracts. See the [service extraction guide](service-extraction.md) for the data flow and offline cutover procedure.

## Domain model and dependency rules

The six business contexts define their language in [the glossary map](../GLOSSARY-MAP.md).
Each service groups business capabilities into domain, application, infrastructure and web packages.
Domain models own state-transition rules and value validation. Application use cases coordinate ports.
Infrastructure owns external I/O and persistence, and web adapters map HTTP requests and errors.

[The domain model decision](adr/0001-service-domain-models.md) records aggregate consistency boundaries
and external ORM mapping. Order owns its priced line items. Stock, holds, account quotas, order events
and issuance retain their existing transaction and lock ordering. The application records durable
publications together with the relevant state change.

Architecture tests in every service check layer dependencies. Functional tests check concurrent writes,
legacy publication replay, physical replica routing, provider callbacks and read projections.

## Purchase consistency

1. Queue admission creates a user/concert shopping token in Redis. The default session lasts ten minutes. Opening-time entrants are randomized; later arrivals join the FIFO queue.
2. PostgreSQL `purchase_guards` serialize a user's hold/order changes for a concert. Stock reservations use conditional updates and cannot decrement below zero.
3. Order creation checks account limits and server-side prices, converts holds to allocations and snapshots the order items. Orders expire after fifteen minutes. Cancellation/expiry returns stock in a local transaction.
4. Idempotency keys protect order creation. An authenticated lookup by key recovers a committed order after a lost response.
5. Ticketing persists an immutable payment intent before remote calls. Payment persists its attempt before provider I/O and retains the original request identity after ambiguous timeouts.
6. A verified provider success creates a durable result outbox entry. Ticketing validates the result against its intent, deduplicates it and commits the paid order, tickets and notification publication together. The ACK is persisted; replay does not issue more tickets.
7. Success for an expired/cancelled order creates a compensation review. It does not reclaim released stock. Manual refund records are operator evidence; the application does not automatically refund through providers.

The stock invariant for a normal sale is `total = available + held + allocated`, where allocated includes awaiting-payment and paid order items. Some legacy catalog seeds contain illustrative sales without corresponding orders; use newly created sales for strict invariant checks.

## Messaging and recovery

- Ticketing's Modulith publication log survives broker outages. RabbitMQ publishing uses confirms; notification consumers commit inbox deduplication with notification rows.
- Email delivery uses owner-fenced database leases. SMTP runs outside database transactions and is at least once: a crash after SMTP acceptance can cause a duplicate email.
- Payment dispatch/result workers use leases and retries. Uncertain attempts are queried using the original identity instead of creating a new charge.
- Redis is the queue/session authority, not the stock authority. Redis outages reject purchase mutations. Loss of Redis state invalidates old shopping tokens.
- Queue admission hints use Redis Pub/Sub across Ticketing replicas. STOMP over WebSocket delivers updates; periodic status refresh compensates for missed hints.
- Check-in atomically marks its local ticket projection used and records the accepted scan. The admission outbox delivers feedback to Ticketing. Offline devices reconcile when syncing and can conflict before that point.

## Contracts and deployment boundaries

`contracts/` contains versioned JSON schemas for payment intents, results, ACKs and notification commands. Stable event/request IDs are retained across retries. Internal HTTP uses dedicated service tokens; provider callbacks verify signatures. The public gateway blocks internal and actuator routes.

Native performance sold-out signal: Ticketing owns stock. Stock statements only append the performance to `performance_availability_dirty` through a statement trigger, so checkout takes no extra lock. The publisher's sweep recomputes each dirty performance from committed stock under a per-performance advisory lock and records in `performance_availability_outbox` (versioned per performance) when it sells out (no available or held place, at least one allocated) or has stock again; held stock is not sold out. `PerformanceAvailabilityPublisher` PUTs `ticketing.performance-availability.v1` to Catalog's `/internal/split/v1/performances/{id}/availability` and marks the version delivered only when Catalog acknowledges it with the same version. Catalog's inbox (`performance_availability_inbox`) ignores stale or duplicate versions and moves the performance only between ON_SALE and SOLD_OUT; DRAFT, CANCELLED and COMPLETED are never overridden. The stored SOLD_OUT only mirrors Ticketing's stock, so Catalog's sale snapshots still carry ON_SALE for it and Ticketing keeps selling places that come back (refunds, expired orders).

The supplied Compose configuration is a single-host development deployment with demo credentials. Real merchant certification, production failover, signing-key rotation, multi-device field testing and large-scale capacity acceptance remain separate work. No 80,000-user capacity claim is made.

## Order event sourcing, phase 1

Core uses PostgreSQL for order streams. Migration V34 creates `order_events` and imports existing orders as `OrderImported` at version 1. The snapshot holds the order and its lines at cutover. States from before that point cannot be rebuilt from the snapshot.

New orders start with `OrderCreated`. Later changes append typed, versioned patches: payment initiation, payment success, expiry and cancellation. Commands hold a row lock on `orders`, read the lifecycle state back from the stream, then append with the expected version. The primary key rejects two writes at the same version. `orders` and `order_items` are synchronous projections that keep the API, quota queries and existing foreign keys working. Stock, the payment ledger, tickets and the notification queue keep their own lifecycles.

The existing transaction still covers stock, the append and the projection. When a payment is accepted, ticket issuance, the inbox ACK and the notification publication stay inside the transaction that processes the result. The SQL replay rebuilds Order data only. It does not call a provider, write stock, create tickets or publish events to the broker.

Stop every old Core writer before running Flyway. Back up the database, rehearse V34 on a copy and check the replay before opening the new writer. Do not run versions from before and after V34 against the same database. Once the new version accepts writes, recover from a reconciled backup or fix forward so the event history is kept. Run `psql -v ON_ERROR_STOP=1 -f scripts/db/verify-order-replay.sql` on the target database with read and temporary-table privileges. The script builds temporary tables at one consistent snapshot, compares every order and rolls back. The current read tables are not swapped automatically.
