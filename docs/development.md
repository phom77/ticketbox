# Development and testing

## Kubernetes

[Run TicketBox on Kubernetes with kind](kubernetes-local.md) covers the local cluster, its scripts and troubleshooting. [Demo deployment on Amazon EKS](aws-eks-demo.md) is the console walkthrough for the AWS demo.

## Run locally

Install Docker Desktop with Compose v2. From the repository root:

```sh
docker compose up -d --build
node scripts/smoke.mjs
```

Open http://localhost:18091. Docker builds the images from source with its bundled Java and Maven. The web image contains the built React application. Named volumes persist databases, Redis, RabbitMQ and application artifacts. Each Java image builds from its own directory under `services/`.

Copy `.env.example` to `.env` only when overriding demo defaults. If changing the public address/port, also update `APP_PUBLIC_URL`, `APP_ALLOWED_ORIGINS` and the provider return URLs. `docker compose logs -f identity catalog ticketing checkin payment notification` shows application logs; `docker compose down` stops the deployment and retains volumes.

To create private Organizer application links locally, configure Identity's signing key first. If there is no `.env` file yet, generate a key and start or recreate Identity.

```sh
(umask 077; set -C; printf 'PASSWORD_RESET_KEY=%s\n' "$(openssl rand -hex 32)" > .env)
docker compose up -d --no-deps identity
```

For an existing `.env`, set its `PASSWORD_RESET_KEY` entry to a generated value and run the Identity command above. Keep that value on subsequent runs. An empty key prevents link creation. Organizer activation email is queued after the application is approved.

The SMTP sink accepts email locally without forwarding it. Its private HTTP endpoint `http://smtp:8080/stats` reports accepted message/PDF counts. MoMo/VNPAY require merchant credentials and publicly reachable signed callbacks; local MOCK checkout requires neither.

For a separate staging deployment, set `TICKETBOX_PAYMENT_PROFILE=staging` for the shared Payment and Ticketing profiles. Use the staging secret store for `VNPAY_TMN_CODE` and `VNPAY_HASH_SECRET`. Set `VNPAY_PAY_URL` and `VNPAY_QUERY_URL` to the merchant's sandbox endpoints. Set `VNPAY_RETURN_URL` and `VNPAY_IPN_URL` to the staging HTTPS origin at `/payment/result` and `/api/payments/webhooks/vnpay`, and register the IPN with the merchant. Confirm `GET /api/payments/providers` returns only `VNPAY` as a buyer before running the checkout. The provider list is empty until the VNPAY settings pass readiness checks.

To enable initial publication of new performances, set `TICKETBOX_PERFORMANCE_SALES_ORGANIZATIONS` on Catalog to the comma-separated UUIDs of the approved organizations. Use `*` for isolated local fixtures that create a new organization on each run. An empty list closes initial publication. An enabled organization still needs a platform decision for the selected performance version and release time. Existing performances keep their stored write mode and continue to process holds, payments and admission. Use the performance operations workspace to suspend sales for an individual show during an incident.

Organizers can no longer create or change legacy one-date concerts: Catalog refuses those writes with 403 `error.concert.organizer-legacy-read-only` and the web app redirects the old organizer concert screens to the event workspace. Platform Admin tools are unchanged. Set `TICKETBOX_ORGANIZER_LEGACY_READ_ONLY=false` on Catalog to roll back. Poster uploads use Cloudinary when its settings are present and otherwise Catalog stores the image itself (table `poster_images`, public `GET /api/v2/events/posters/{id}` with immutable caching), and artist biography PDFs for native events are stored under `<ARTIST_BIO_STORAGE_ROOT>/events/<eventId>/`.

Set a separate `PASSWORD_RESET_KEY` of at least 32 bytes in Identity's secret store to enable buyer recovery and private Organizer links. Notification uses `APP_PUBLIC_URL` for reset and Organizer activation emails. Use an HTTPS origin and the staging SMTP relay outside local development. Keep the key stable while deliveries or links remain outstanding. Set the approved HTTPS destinations before building the web image. `VITE_SUPPORT_URL` is for buyer support, `VITE_SUPPORT_EMAIL` is the mailbox Organizer Settings offers for asking TicketBox to change the approved organization name (an absent or malformed address hides the link), `VITE_TERMS_URL` is for ticket purchases and refunds, and `VITE_ACCOUNT_TERMS_URL` and `VITE_PRIVACY_URL` are for account registration. An absent or invalid destination hides its link.

```sh
docker compose up -d --scale payment=2
docker compose --profile monitoring up -d
```

Optional monitoring exposes Prometheus at http://localhost:9090 and Grafana at http://localhost:3000. Grafana's local login is `admin` / `ticketbox-local` unless `GRAFANA_PASSWORD` is set. In the default Compose deployment, Prometheus scrapes Ticketing. Payment and Notification metrics have separate authentication requirements.

### Environment files

`.env.dev.example` and `.env.prod.example` are the tracked templates. Copy one to `.env.dev` or `.env.prod`, which stay untracked, and pass it explicitly. Compose then reads that file instead of `.env`; variables already exported in the shell still win.

```sh
cp .env.dev.example .env.dev
docker compose --env-file .env.dev up -d --build

cp .env.prod.example .env.prod                    # fill in every empty value
node scripts/check-env.mjs .env.prod              # names unsafe variables, never prints values
docker compose --env-file .env.prod -f compose.yaml up -d --build
```

Run the check before a public deployment: Compose itself falls back to the local default for an empty value. `-f compose.yaml` leaves out the override that publishes database ports. HTTPS is terminated in front of the gateway, not by Compose.

Database and broker passwords (`*_DB_*PASSWORD`, `*_DB_PASSWORD`, `RABBITMQ_PASSWORD`) are applied when a volume is first created. Changing one for an existing volume breaks the connection unless the password is also changed inside PostgreSQL or RabbitMQ.

`DEMO_ACCOUNTS_PASSWORD` (at least 8 characters) makes Identity replace the password of the eight seeded demo accounts at startup. Set it before the first public start, because sessions already issued stay valid. Unsetting it later does not restore `password123`. `scripts/smoke.mjs` signs in with `password123` and so fails against such a stack; `scripts/seed/demo.mjs` run from the host needs `TICKETBOX_DEMO_PASSWORD` set to the same value (the Compose `seed` service does this itself).

VNPAY on a local stack uses `TICKETBOX_PAYMENT_PROFILE=dev` with sandbox credentials and `VNPAY_QUERY_URL` set, since the sandbox cannot call localhost with an IPN.

### Health probes and gateway configuration

Each application answers `/actuator/health/liveness` and `/actuator/health/readiness` on its own port without credentials. Readiness includes the service database; liveness has no dependency checks. The gateway returns 404 for `/actuator`.

The gateway routes live in `frontend/nginx/nginx.conf.template` and are built into the web image, so rebuild it after a change (`docker compose up -d --build gateway`). The container renders the template at start from `NGINX_RESOLVER` (default `127.0.0.11`, Docker DNS) and `UPSTREAM_SUFFIX` (default empty; for Kubernetes, `.<namespace>.svc.cluster.local`).

### Demo catalogue

A fresh stack has no events. The legacy demo concerts and their orders, tickets and check-in rows were removed by Catalog V28, Ticketing V29 and Check-in V15, and Identity V17 adds the TicketBox house organization (id `00000000-0000-0000-0000-00000000b0c5`). `scripts/seed/demo.mjs` fills the stack with native events through the public and organizer APIs, working as the seeded admin under support access (ADR 0008). It turns on the sales permission of each organization it uses through `PUT /api/admin/organizations/{id}/sales-permission`, so `TICKETBOX_PERFORMANCE_SALES_ORGANIZATIONS` can stay empty:

```sh
docker compose --profile demo run --rm seed          # or: node scripts/seed/demo.mjs http://localhost:18091
```

It creates the Riverside Arts and Saigon Live organizations when missing and eleven events across them and TicketBox. Together they cover every lifecycle badge (Draft, In review, Scheduled, Live, Ended, Cancelled) and the sales badges Not on sale, On sale and Sales closed, with GA and seated examples, MOCK-paid orders by `audience@ticketbox.com` and one refund request. Re-running skips events whose title already exists for the organization. Pass `--skip-timed` to leave out Live, Ended and Sales closed.

The Sold out badge is real: Indie Rooftop Night sells its whole stock through MOCK checkout, Ticketing sends the availability signal (`contracts/ticketing.performance-availability.v1.json`) and Catalog moves the performance from ON_SALE to SOLD_OUT within seconds (verified on a local stack). Known limits: a release can only open a sale window in the future, so those three events use windows of a few minutes and the run takes about four minutes; the badges then age by themselves, so a stack that is seeded and left alone moves from Live to Ended without any action. Partially created events are not repaired on re-run: remove the volumes (`docker compose down -v`) to start again.

### Bulk seed for UI, pagination and reports

`scripts/seed/bulk.mjs` adds a larger, realistic data set on top of whatever the local stack already holds: 80 buyers (`buyer01@seed.ticketbox.test` to `buyer80@…`), eight organizations with a manager each (`manager@<slug>.seed.ticketbox.test`), and over 70 events across every segment and lifecycle/sales badge with several hundred MOCK-paid, expired and refund-requested orders. All passwords are `password123`.

```sh
node scripts/seed/bulk.mjs                  # about 10 minutes; --events=N for a smaller run, --no-backdate to skip history
```

The release flow only opens sales in the future, so the script then moves each seeded performance and its orders back in time directly in the local databases (`docker compose exec`), giving past shows dates up to 120 days ago and on-sale shows weeks of sales history. Order event payloads move with their orders, so order replay still matches. Manager accounts get the ORGANIZER role in the Identity database because activation links go to the local mail sink. Use it on local stacks only. Re-running skips events that already exist; the manifest is kept in `.artifacts/seed/`.

### Organizer showcase seed

`scripts/seed/organizer.mjs` runs after `demo.mjs` and `bulk.mjs` and makes every Organizer screen and state demonstrable through the real APIs (organizer, admin review, MOCK checkout, refund cases, statements, guest-list import and the admin batch run, invitations). It creates the organization **Hồng Phúc Entertainment** with a filled-in profile and statement details, and a second small organization, **Nhà Hát Kịch Nhỏ Sài Gòn**, where the same manager is only an EVENTS member (organization switcher and locked states).

```sh
node scripts/seed/organizer.mjs                                   # about 8 minutes on a stack that already has demo.mjs and bulk.mjs data
node scripts/seed/organizer.mjs http://localhost:18140 --project=ticketbox-e2e-orgseed   # isolated Compose project
```

Sign in with the password `password123` (`TICKETBOX_DEMO_PASSWORD`): `manager@hongphuc.organizer.seed.ticketbox.test` (all grants); `events@`, `finance@`, `eventsfinance@`, `members@` and `gate@` (ADMISSION only, assigned as gate staff) at the same domain (one grant combination each); `former@` (deactivated member); `owner@nhahatnho.organizer.seed.ticketbox.test` (second organization); `noorg@organizer.seed.ticketbox.test` (organizer without an organization). Buyers are `khach01@` to `khach48@organizer.seed.ticketbox.test`.

It covers events in every lifecycle and sales state (draft with and without performances, in review, changes requested with a reason, a content change in review, scheduled release, on sale, paused with a reason, sold out, sales closed, live, ended, cancelled, a pending postponement request), a five-date event with mixed states, general admission, zones and a reserved-seating map, orders over the last 90 days, refund requests in every reachable status (REQUESTED, APPROVED, REJECTED, WITHDRAWN, REFUNDED, FAILED), settlement statements (issued, re-issued as revision 2, out of date after a refund, and ended performances not yet issued), guest lists with some guests checked in, ticket check-ins at three gates, members for each grant combination and pending email invitations. `--scale=0.5` halves the order counts.

Like `bulk.mjs`, it uses SQL through `docker compose exec` only for what has no API, and only on local stacks: promoting accounts to the ORGANIZER or ADMIN role, moving schedules, orders and refunds back in time, and reading the id of the refund case that an approved refund request opened. Pass `--project=NAME` (or `TICKETBOX_COMPOSE_PROJECT`, `TICKETBOX_COMPOSE_ENV_FILE`, and `TICKETBOX_COMPOSE_FILES` for extra Compose files) so that the SQL reaches the same Compose project as the base URL; `bulk.mjs` honours `--project` and `TICKETBOX_COMPOSE_PROJECT` too. Re-running skips what exists; a run that failed halfway is not repaired, so remove the volumes and start again. The manifest is written to `.artifacts/seed/organizer-manifest.json`. Known limits: the organization logo needs the logo store (Cloudinary) to be configured, otherwise the upload is skipped with a warning; event posters are not seeded for the same reason; Sold out shows for Demo: Indie Rooftop Night and for the show that `buyer.mjs` sells out.

### Buyer showcase seed

`scripts/seed/buyer.mjs` runs after `demo.mjs` (`bulk.mjs` and `organizer.mjs` are optional) and makes every buyer-facing state demonstrable through the real APIs. It creates the organization **Sao Việt Live** (managed by `organizer@ticketbox.com`) with nine events and three buyer accounts:

```sh
node scripts/seed/buyer.mjs                                   # about 15 minutes; http://localhost:18091
node scripts/seed/buyer.mjs http://localhost:18160 --project=ticketbox-audience --env-file=PATH   # isolated Compose project
```

Sign in with `TICKETBOX_DEMO_PASSWORD` (default `password123`):

| Login | Purpose |
| --- | --- |
| `lan@buyer.seed.ticketbox.test` | Main buyer: orders (paid, awaiting payment, expired, buyer-cancelled, refunded), tickets (valid, used, cancelled, transferred, received), transfers (sent and received, pending and accepted), a refund request in every reachable status, notifications of every type, some read and some unread |
| `khang@buyer.seed.ticketbox.test` | Counterpart in the transfers, bought out the sold-out show, waits in the open waiting room |
| `ha@buyer.seed.ticketbox.test` | No orders, tickets or notifications (empty states) |
| `organizer@ticketbox.com` | Opens the preview of **Đêm Thơ và Nhạc**, which waits in release review (`/organizer/events/<id>/preview`, the id is in the manifest) |

Events: **Sài Gòn Âm Sắc 2027** (on sale, three dates: zones, a reserved-seating map and general admission), **Phố Cổ Acoustic Night** (really sold out through MOCK checkout; the script waits until Catalog shows SOLD_OUT), **Jazz Trên Sông** (sales paused by the organizer with a reason), **Gala Nhạc Phim: Ký Ức Điện Ảnh** (postponed, paid order plus a postponement refund request), **Hội Chợ Âm Nhạc Mùa Đông** (cancelled, paid order), **Đêm Nhạc Mở Bán Sớm** (sale opens in about six hours: waiting room not open yet), **Live Concert: Phòng Chờ Mở** (sale opens in about 45 minutes: waiting room open, with one buyer in it), **Ánh Sao Concert** (the main buyer's order set) and **Đêm Thơ và Nhạc** (in review). The two waiting-room events age with the clock: once their sale opens, remove the volumes and reseed to see the waiting room again.

Notes and limits:

- **Posters.** Cloudinary is not configured locally, so the script writes `poster_url` of every event without a poster through SQL (local stacks only) to one of ten original SVG placeholders in `frontend/public/seed-posters/`, which the web image serves at `/seed-posters/<name>.svg`. Rebuild the web image after changing them. The buyer image component accepts relative URLs.
- **Payment failed.** A failed MOCK payment (`POST /api/mock-payments/{orderId}/fail`) leaves the order `AWAITING_PAYMENT` with a `FAILED` payment attempt (retry is offered); Ticketing has no transition to `PAYMENT_FAILED`, so the order status never appears. The seeded failed attempt is that state.
- **Awaiting payment** is a real order inside its 15-minute window. Re-running the script creates a new one when none is left. **Expired** is one order whose window the script ends through SQL, because the setting cannot go below five minutes; the expiry worker then expires it through the normal path.
- **Used** tickets are set through the admin ticket-status API, not a gate scan. **Event reminder** notifications come from `POST /api/admin/concerts/{id}/reminders/send`, because the scheduled reminder only looks at shows starting in 23 to 25 hours.
- SQL (through `docker compose exec`, local stacks only) is used for posters, the expired order and the refund case id. Pass `--project=NAME` as for the other seeds. Re-running skips what exists and repairs buyer orders only when the main buyer has no order on the showcase show; a run that failed halfway is otherwise not repaired. The manifest, with ids and a summary read back from the API, is `.artifacts/seed/buyer-manifest.json`.


### Real-stack journey

`scripts/e2e/buyer-real-journey.mjs` walks the whole buyer journey in headless Chromium against a seeded stack, with real APIs and no mocks: anonymous browsing (home, catalogue filters, every event state, sign in, register, forgot password, 404, language and theme), the main buyer's account (notifications, tickets, ticket detail, profile, orders and refunds), the empty account, and purchases by fresh accounts (queue, ticket selection by list and seat grid, hold and release, quota, checkout, MOCK payment, confirmation, ticket and notification, refusals for the sold-out, paused and cancelled shows). Every page is also checked for console and API errors, horizontal overflow, text under 14px, targets under 44px and missing labels or alt text; screenshots go to `.artifacts/journey/`.

```sh
npm ci --prefix scripts/e2e && npx --prefix scripts/e2e playwright install chromium
node scripts/e2e/buyer-real-journey.mjs http://localhost:18160 [--only=anon-home,purchase-waiting-room] [--no-shots]
```

Run it after `scripts/seed/demo.mjs` and `scripts/seed/buyer.mjs`, against the stack's gateway. It exits non-zero on a failed section or any finding, and writes `report.json` next to the screenshots. Sections that create state use fresh accounts, so the script can be repeated; the main buyer's unread notifications and the refund request it submits are used up by the first run. The waiting-room event opens its sale about 45 minutes after seeding: before that the script checks the queue and leaves, after that it also reaches admission. To test a web build that is not in the stack's image, serve it with `vite preview` and a proxy of `/api` to the gateway (the proxy must rewrite `Origin`), and set `JOURNEY_CHROMIUM_ARGS=--disable-web-security` so the page can call the stack's absolute MOCK payment URL.

### File storage

Catalog (artist biography PDFs) and Check-in (guest-list uploads, scheduled imports, archives and error reports) keep files on local disk by default. Replicas need S3-compatible object storage to share files:

| Variable | Meaning |
| --- | --- |
| `TICKETBOX_STORAGE_TYPE` | `disk` (default) or `s3` |
| `TICKETBOX_STORAGE_S3_BUCKET` | Existing bucket, required with `s3`. Both services can share it (`artist-bio/` and `guest-list/` prefixes) |
| `TICKETBOX_STORAGE_S3_REGION` | Optional; otherwise the AWS default region chain |
| `TICKETBOX_STORAGE_S3_ENDPOINT` | Optional URL of an S3-compatible server; enables path-style access and defaults the region to `us-east-1` |

Credentials come from the AWS default provider chain (for example EKS Pod Identity). In Compose, set `TICKETBOX_STORAGE_S3_ACCESS_KEY_ID` and `TICKETBOX_STORAGE_S3_SECRET_ACCESS_KEY` for an S3-compatible server; the host's own `AWS_*` variables are not forwarded. In `s3` mode the scheduled guest-list import reads `guest-list/incoming/<concertId>/*.csv`. Files already on disk are not migrated, so switch before accepting uploads.

## Web and scanner

Node.js 24 is used by Docker and CI. The web development server can call the running gateway:

```sh
cd frontend
npm ci
npm run dev
```

Set `VITE_API_BASE_URL=http://localhost:18091` in `frontend/.env.local` before starting Vite. For direct cross-origin development, add `http://localhost:5173` to `APP_ALLOWED_ORIGINS` and recreate the services receiving browser requests. Production web assets use the gateway's same origin.

See [the scanner guide](../mobile-scanner/README.md) for Expo, physical-device addressing and offline behavior.

## Planning changes

Use OpenSpec for new substantial changes to user journeys, business invariants,
or HTTP, event, and data contracts. Keep small fixes and documentation updates
in the regular review workflow. Continue in-flight work under
[`docs/superpowers/`](superpowers/) using its existing plans and specs. Link
relevant accepted requirements and ADRs from new proposals.

1. Use `$openspec-explore` in Codex when the problem or constraints need discovery.
   Use `$openspec-propose` to draft the proposal, design, testable spec deltas
   and tasks under `openspec/changes/`.
2. Get the proposal, requirements, design and tasks reviewed before applying.
   Capture expected failures and compatibility risks as well as the happy path.
   Record significant architectural decisions in [`docs/adr/`](adr/).
3. After approval, use `$openspec-apply-change`. Run the checks below for the
   affected areas and review the diff against the accepted requirements.
   Run `openspec validate <change-id> --type change --strict` to check the
   change artifacts.
4. After acceptance, use `$openspec-archive-change` to archive the change and
   update the durable specifications under `openspec/specs/`. Update the
   project docs affected by the accepted change.

This repository includes the OpenSpec configuration and Codex skills. Check
your CLI with `openspec --version`. For installation options, see the
[official OpenSpec guide](https://openspec.dev/docs/installation).

## Verification

The shared CI script runs the six-service Maven reactor, image ownership checks, frontend lint/build and scanner typecheck. It also validates the default and lab Compose configurations. Docker must be available for Testcontainers. PowerShell 7, Python 3 and Node.js 24 are required for the shared checks.

```sh
pwsh -File scripts/ci/verify.ps1
```

By default Maven/Java 21 run in Docker, with `host.docker.internal` mapped to the Docker host for Testcontainers. With Java 21 installed locally, use `-BackendMode Local`. Surefire writes XML under each application's `target/surefire-reports/`. CI records those results and JAR hashes in `.artifacts/verification/verification.json`. [Required suites by function](../scripts/ci/java-suites.json) identifies the required suites for each of the six services.

Run these checks from the repository root. Each service requires Java 21: the Maven enforcer stops a build on any other JDK before compiling. Without a local JDK 21, run the same Maven arguments through `scripts/mvnw-docker.sh`. It runs Maven in a Java 21 container as your user, shares `~/.m2` (set `TICKETBOX_MAVEN_HOME` to use another directory) and lets Testcontainers start sibling containers through the host Docker socket. It needs neither PowerShell nor a host JDK.

```sh
./mvnw -B -ntp clean verify
./mvnw -B -ntp -f services/ticketing/pom.xml clean verify
./mvnw -B -ntp -f services/payment/pom.xml test -Dtest=PaymentIntegrationTest
scripts/mvnw-docker.sh -B -ntp clean verify
scripts/mvnw-docker.sh -B -ntp -f services/payment/pom.xml test -Dtest=PaymentIntegrationTest
python3 scripts/ci/verify-service-boundaries.py --service ticketing
```

Testcontainers reads `api.version=1.44` from each service's `src/test/resources/docker-java.properties`, the minimum API version Docker Engine 29 accepts. If `clean` cannot delete files in a `target/` directory, an earlier root container build created them. Remove that directory with root permissions, for example `docker run --rm --security-opt label=disable -v "$PWD/services/catalog:/svc" alpine:3 rm -rf /svc/target`.

```sh
cd frontend
npm run lint
npm test
npm run build
cd ../mobile-scanner
npm ci
npm run typecheck
```

`npm run lint` runs ESLint, the Prettier check and the translation check. Run `npm run format` to apply Prettier formatting. `npm test` runs the Vitest unit and component tests once in jsdom with the English catalogs; `npm run test:watch` reruns them on change. Put tests next to their module as `*.test.ts` or `*.test.tsx`; `npm run build` type-checks them through `tsconfig.test.json`. Run one file with `npm test -- src/features/discovery/filters.test.ts` or one test with `npm test -- -t "time zone"`. The browser fixtures under `scripts/e2e/` cover full journeys.

To skip the formatting commit in `git blame`, run `git config blame.ignoreRevsFile .git-blame-ignore-revs`.

## Adaptive concert admission

The existing fixed queue policy is the default. To try the adaptive policy locally, start the
updated Ticketing service before serving the updated web client. Enable the policy when no
opening draw is in progress. Use the same setting for every Ticketing worker.

```sh
TICKETBOX_QUEUE_ADAPTIVE_ENABLED=true \
PURCHASE_GLOBAL_RATE=250 PURCHASE_GLOBAL_BURST=250 \
PAYMENT_GLOBAL_RATE=170 PAYMENT_GLOBAL_BURST=170 \
docker compose up -d --build ticketing
```

Redis keeps a buyer's queue place for three minutes after their last successful renewal
(`TICKETBOX_QUEUE_ADAPTIVE_PRESENCE_TTL=PT3M`). Checkout sessions still use their existing expiry.
The example request budgets allow up to 66 new shopping sessions per second across concerts
before health reductions. They are sizing inputs for local testing. The existing payment
dispatcher claims two intents per scheduled invocation per worker. Its backlog can slow admission
even when the HTTP endpoints are healthy.

Set `TICKETBOX_QUEUE_ADAPTIVE_ENABLED=false` and recreate every Ticketing worker together to roll
back. Restore the original purchase and payment request budgets if they were raised for the
adaptive run. Keep the Redis data so waiting order and issued shopping-session tokens carry over.
The web client falls back to its original polling and socket behavior when the server omits
`pollAfterMs`.

## Distributed and browser regression

```sh
pwsh -File scripts/e2e/run.ps1 -Build
pwsh -File scripts/e2e/run.ps1 -Restore
```

These scripts use a separate `ticketbox-e2e` project on port 18092. They create two organizations, exercise checkout and scoped operations, verify that unscoped staff routes are blocked over gateway and LAN, and stop Identity to test authorization failure. Check-in persistence tests still exercise admission concurrency and offline sync. The optional restore rehearsal checkpoints writers and boots all six applications against restored databases. Test output stays in `.artifacts/e2e/`. The helper rejects project names outside its test namespace.

Include the password-reset and SMTP outage fixture by setting a local-only key for the isolated run.

```sh
PASSWORD_RESET_KEY=ticketbox-e2e-only-password-reset-key-at-least-32 pwsh -File scripts/e2e/run.ps1 -Build -Restore
```

The gateway rehearsal uses MOCK payment and simulated manual refund evidence. A staging operator verifies the actual refund on the VNPAY merchant console before recording its reference, amount and completion time in TicketBox.

Run the A6 local acceptance rehearsal from the repository root.

```sh
pwsh -File scripts/e2e/run.ps1 -LocalAcceptance -Build
```

The command uses project `ticketbox-e2e-acceptance`, loopback ports 18096 and 18097, fixture secrets, MOCK payment and the SMTP sink. It exercises two fixture organizations and restores copied databases. Results are in `.artifacts/e2e/local-acceptance/`. The report records a quiesced checkpoint and elapsed recovery time. The local load fixture measures eight shoppers competing for three tickets, one quota rejection and an accelerated hold expiry. These measurements apply to the local fixture and host.

The journey reports aggregate operations counts by owner. For a failed email, use the platform exception queue, inspect the delivery status, retry the same command once and confirm the record becomes sent. For pending settlement or reconciliation, inspect the Payment review and result backlog. For missing issuance or delayed admission projection, inspect the corresponding Ticketing and Check-in outbox and confirm it drains after recovery. The A6 report records an injected email failure and the count after retry. CI publishes the named JSON summaries. Dumps, generated overlays and raw E2E logs stay local.

For performance sales, start an isolated `ticketbox-e2e-seating` project on loopback ports 18105 and 18106 with `TICKETBOX_PAYMENT_PROFILE=dev` and `TICKETBOX_PERFORMANCE_SALES_ORGANIZATIONS=*`. Use this fixture to rehearse one-room GA, multiple GA areas, a hybrid with numbered seats, and an arena-sized map.

```sh
export E2E_PROJECT=ticketbox-e2e-seating E2E_PORT=18105 CHECKIN_PORT=18106
export E2E_REPORT_DIRECTORY=.artifacts/e2e/seating
python3 scripts/e2e/performance-sales.py
node scripts/e2e/performance-organizer.mjs
node scripts/e2e/performance-seat-assignment.mjs
python3 scripts/e2e/performance-arena.py
node scripts/e2e/performance-arena-browser.mjs
```

With the updated gateway and the same isolated fixture running, verify the Admin and Organizer workspaces.

```sh
export TICKETBOX_E2E_URL=http://127.0.0.1:18105
node scripts/e2e/operations-appearance.mjs
node scripts/e2e/performance-admin-navigation.mjs
node scripts/e2e/performance-admin-operations.mjs
node scripts/e2e/concert-directory.mjs
node scripts/e2e/operations-reports.mjs
TICKETBOX_DASHBOARD_URL="$TICKETBOX_E2E_URL" node scripts/e2e/operations-dashboard.mjs
TICKETBOX_E2E_LIVE_URL="$TICKETBOX_E2E_URL" node scripts/e2e/operations-reports.mjs --live
```

For the organizer event workspace and sales reporting walkthrough, start an isolated `ticketbox-e2e-wave1` project on loopback ports 18110 and 18111 with the same fixture environment, recreate Check-in with `GUEST_LIST_IMPORT_CRON="*/15 * * * * *"` so queued guest imports run within seconds, and run `E2E_PROJECT=ticketbox-e2e-wave1 node scripts/e2e/organizer-wave1.mjs` with `TICKETBOX_E2E_URL=http://localhost:18110`. It creates a native event, stages and approves a content revision, deletes a draft performance, opens a legacy concert read-only, imports guests, sells two performances, refunds one order and checks the Sales report and Overview as FINANCE and EVENTS-only members. Screenshots at 1440, 834 and 390 pixels go to `.artifacts/e2e/wave1/screenshots/`.

The final organizer walkthrough (`scripts/e2e/organizer-final.mjs`) covers classification, guided scheduling, seating and ticket authoring, settings and statements, and native check-in on the same kind of isolated project (for example `ticketbox-e2e-final` on ports 18120 and 18121, Check-in recreated with the short guest import cron through a Compose override file). Run `organizer-wave1.mjs` first for the Wave 1 regression, then `TICKETBOX_E2E_URL=http://localhost:18120 E2E_PROJECT=ticketbox-e2e-final node scripts/e2e/organizer-final.mjs`; set `FLOWS=2,3a,4b` to run a subset. It moves one fixture performance into the past by updating Ticketing's `performance_sales.ends_at` so a statement can be issued. Screenshots go to `.artifacts/e2e/final/screenshots/`.

The admin workspace walkthrough (`scripts/e2e/admin-workspace.mjs`) runs against a live isolated project, for example `ticketbox-e2e-admin` on ports 18130 and 18131 with the fixture environment above. It checks the sidebar groups and drawer, the redirects from retired screens, the Needs action board, support-mode event creation and the banner, support sessions, platform sales and CSV export, the review queue tabs and organizer isolation, at 1440 and 390 pixels. Open the app through the host in `APP_ALLOWED_ORIGINS` (`localhost`, not `127.0.0.1`), or API writes from the browser fail with 403. The fixture sets a second organizer's role through `docker compose exec identity-db`, so keep `E2E_PROJECT` set.

```sh
export E2E_PROJECT=ticketbox-e2e-admin E2E_PORT=18130 CHECKIN_PORT=18131
TICKETBOX_E2E_URL=http://localhost:18130 node scripts/e2e/admin-workspace.mjs
```

The directory, report and dashboard browser fixtures intercept API responses to exercise paging, recovery and organization changes. The live report test checks Ticketing's finance read and export permissions with a fixture organization. The performance organizer journey above exercises creation, correction, approval and reporting against the running services.

Use `E2E_COMPOSE_OVERRIDE` if the isolated project uses additional Compose files. Run the basic split journey before the restore rehearsal. If the report directory contains fresh output from `performance-sales.py`, restore also verifies the V2 write mode and paid-order replay against the copied databases. Recreate Catalog with an empty publication allowlist to close publication of new shows. Existing pilot shows can disable offers through a sale revision while confirmed quotes expire. A show released through scheduled review keeps its approved offer terms. Use the performance operations workspace for a disruption affecting an open sale.

The organizer supports interactive SVG maps with a `viewBox` and section groups marked with `data-code` and `data-kind` (`GA` or `ASSIGNED`). Use a polygon for the section outline. An assigned seating section contains groups marked `data-row`, each containing seat groups marked `data-seat` with circular coordinates (`cx`, `cy`). The seat assignment rehearsal contains portable examples. PNG and JPEG remain available as floor-plan backgrounds for drawing layout geometry. After saving the geometry, use Seat assignment to choose a section, add a seated ticket type and assign its seats.

While the acceptance stack is running, repeat the aggregate check from a second terminal.

```sh
E2E_PROJECT=ticketbox-e2e-acceptance E2E_PORT=18096 python3 scripts/e2e/split.py --operations
```

While the isolated stack is running, use Chromium to exercise organizer approval, invitations, organization selection and mobile buyer checkout through MOCK payment and QR recovery.

```sh
npm ci --prefix scripts/e2e
npx --prefix scripts/e2e playwright install chromium
node scripts/e2e/organization-workspace.mjs
```

Checkout recovery regression uses mocked API responses to test lost responses, reloads, failed attempts and late settlement at desktop/tablet/mobile viewports:

```sh
npm ci --prefix scripts/e2e
npx --prefix scripts/e2e playwright install chromium
node scripts/e2e/checkout-recovery.mjs
```

Build the frontend first. This browser suite does not replace live purchase/provider integration tests.

Run the web language checks against Vite on port 5184.

```sh
VITE_API_BASE_URL=http://localhost:5184 npm --prefix frontend run dev -- --port 5184 --strictPort
node scripts/e2e/web-language.mjs
```

Add web translations in `frontend/src/i18n/<language>/`. The supported language list lives in `frontend/src/i18n/index.ts`. Use stable message keys, translate complete phrases, and run `npm --prefix frontend run lint` to check catalog coverage, interpolation variables and plural forms.

Run the buyer browser fixtures against the Vite server.

```sh
VITE_API_BASE_URL=http://localhost:5185 npm --prefix frontend run dev -- --host 127.0.0.1 --port 5185 --strictPort
```

```sh
node scripts/e2e/buyer-event-and-queue.mjs
node scripts/e2e/purchase-seat-selection.mjs
node scripts/e2e/buyer-ticket-wallet.mjs
node scripts/e2e/buyer-notification-inbox.mjs
node scripts/e2e/buyer-discovery.mjs
node scripts/e2e/buyer-navigation-auth.mjs
node scripts/e2e/buyer-account-orders.mjs
```

The fixtures cover responsive behavior, keyboard interaction and recovery using mocked API responses. The header search field is the `Find events` combobox; `buyer-navigation-auth.mjs` also covers the header language and theme controls. Use `organization-workspace.mjs` with the isolated gateway to verify that a MOCK purchase results in a ticket the buyer can reopen after reload.

The public `/events` page queries Catalog for title, venue, city, category, price range, event date and sale status; Catalog applies these conditions before pagination, and `?page=` records how many result pages are loaded. City is derived from the last part of the venue address.

## Database changes

Add new Flyway migrations to the owning application's migration directory. Keep existing migrations intact: their checksums are part of already initialized databases. Each of the six services has its own Flyway history. Generated reports, credentials, database dumps and local datasets must stay out of Git.


## Split-service verification

Python acceptance scripts under `scripts/e2e/` exercise the six-service topology. Use an isolated `E2E_PROJECT` and `E2E_PORT`, or use the PowerShell E2E entry point.

Phase 5–6: see [replication and partitioning lab](lab-replication-partitioning.md) for the `compose.lab.yaml` override, acceptance commands, switchover and benchmark evidence.

## Web staff check-in

Staff accounts (role `STAFF`, `ADMISSION` in the selected organization, active assignment) use `/staff`, `/staff/check-in`, `/staff/guests` and `/staff/history`. The pages call only `/api/v2/staff/performances`, the routes the Android scanner uses, and never `checkin-dataset` or `sync`. The web app is a desk and backup tool: it is online only, never queues scans, and shows "Allowed in" only after Check-in confirms. Live camera scanning needs `getUserMedia` and `BarcodeDetector` (Chromium browsers); manual entry and image upload always work. Organizers with `EVENTS` see a Check-in panel in each released performance (refreshed every 15 seconds while visible). Verify with `npm --prefix frontend test` and `scripts/mvnw-docker.sh -B -ntp -f services/checkin/pom.xml verify`.

