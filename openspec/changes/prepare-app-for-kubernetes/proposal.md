## Why

The product owner plans a short-lived AWS deployment to record a demo video and then delete it, with a local Kubernetes (kind) rehearsal first. Every application must be able to run several replicas, and payments use the VNPAY sandbox. The application currently assumes Docker Compose on one machine: the gateway depends on Docker DNS, four services block the health probe paths, seeded accounts keep a publicly documented password, and credentials are hardcoded in Compose.

## What Changes

- Allow unauthenticated liveness and readiness probes in Identity, Catalog, Ticketing and Check-in.
- Enable graceful shutdown in those four services (Payment and Notification already have it).
- Build the gateway configuration into the web image and make DNS resolver and upstream host suffix configurable.
- Let a deployment replace the password of every seeded demo account.
- Take database and broker passwords from environment variables, keeping today's local defaults.
- Store artist biography PDFs and guest-list files in S3-compatible object storage when configured; Compose keeps using disk.
- Make scheduled work safe when several replicas run it, including the Catalog scheduler lock that is declared but never enabled.
- Connect the waiting room over WebSocket without the SockJS fallback, so no sticky sessions are needed.
- Add `.env.dev.example` and `.env.prod.example`; the real `.env.dev` and `.env.prod` stay untracked.

## Capabilities

### New Capabilities
- `container-deployment-readiness`: how the applications behave when run by an orchestrator and configured per environment.

### Modified Capabilities
None.

## Impact

Four service configurations and security filters, Identity startup, the web image, `infra/nginx`, `infra/postgres`, Compose files, environment templates and development docs. Guest-list and artist-biography storage adapters, scheduled jobs and the waiting-room connection also change. No REST API, message contract or released migration changes.

## Out of scope

Kubernetes manifests (next change), AWS resources, IAM roles, image publishing, a real mail provider, central logging and a custom domain.
