## Context

Target: kind locally, then a short-lived AWS demo behind a CloudFront default domain. Any application may run several replicas. Local Compose must keep working with no new required settings.

## Decisions

1. **Probes.** Permit `/actuator/health/**` and enable probe groups. Liveness has no dependency checks. Readiness includes the service database. The public gateway keeps returning 404 for `/actuator`.
2. **Graceful shutdown.** `server.shutdown: graceful` with a 20s phase timeout, matching Payment and Notification and fitting the 30s stop period.
3. **Gateway.** Keep Nginx as the single router instead of translating its routes into Ingress rules. The web image renders the configuration from a template at start, with `NGINX_RESOLVER` (default `127.0.0.11`) and `UPSTREAM_SUFFIX` (default empty, `.<namespace>.svc.cluster.local` in Kubernetes).
4. **Demo accounts.** Released seed migrations stay untouched. When `DEMO_ACCOUNTS_PASSWORD` is set, Identity replaces the password of the seeded accounts (fixed seed ids) at startup. Unset means no change. A value shorter than 8 characters stops startup.
5. **Credentials.** Compose and the PostgreSQL init scripts read passwords from variables whose defaults equal today's values. Changing them affects new database volumes only.
6. **Environment files.** Templates are tracked; real files are ignored by the existing `.env.*` rule. Use `docker compose --env-file .env.dev up`. `.env.prod.example` leaves every secret empty. The existing `.env` keeps working.
7. **File storage.** The existing storage ports get an S3 adapter next to the disk adapter, chosen by configuration. Stored references become object keys. Credentials come from the AWS default provider chain (Pod Identity on EKS); a custom endpoint is allowed for the S3-compatible server used in kind. Existing disk files are not migrated.
8. **Scheduled work.** Audit each `@Scheduled` method. Keep existing lease or version guarantees where they already prevent duplicate effects; otherwise take a ShedLock lock. Queue pushes and metric sampling stay per replica. Stock, hold, quota and order transaction ordering does not change.
9. **Waiting room.** Keep STOMP; remove the SockJS layer on server and client. Enable simple-broker heartbeats with a task scheduler, since SockJS currently provides the server heartbeat. The existing HTTP status refresh covers networks that block WebSocket.
10. **Payments.** VNPAY sandbox needs configuration only. Locally, confirmation relies on the query API; the public deployment registers the HTTPS IPN URL.

## Risks

- A job that has no duplicate protection and is missed by the audit can send repeated effects. Each job gets a recorded verdict in the tasks.
- An open browser tab built with SockJS cannot reconnect after the server change; reloading fixes it.

- Replacing demo passwords does not end sessions already issued. Set the value before the first start of a public deployment.
- Compose does not reject an empty production secret that has a local default, so the production template needs a check script that fails on empty or default values.
