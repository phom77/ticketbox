## 1. Service runtime
- [ ] 1.1 Permit and enable health probes in Identity, Catalog, Ticketing, Check-in; test anonymous access
- [ ] 1.2 Enable graceful shutdown in the same four services

## 2. Gateway
- [ ] 2.1 Turn the Nginx configuration into a template built into the web image
- [ ] 2.2 Update Compose and any CI or E2E reference to the mounted file

## 3. Credentials and environments
- [ ] 3.1 Parameterize database and broker passwords in Compose and PostgreSQL init scripts
- [ ] 3.2 Replace demo account passwords from `DEMO_ACCOUNTS_PASSWORD`, with tests
- [ ] 3.3 Add `.env.dev.example`, `.env.prod.example`, a production check script, and local `.env.dev` / `.env.prod`
- [ ] 3.4 Document usage in `docs/development.md`

## 4. Replicas and storage
- [ ] 4.1 S3 adapter for artist biography PDFs, with tests against an S3-compatible server
- [ ] 4.2 S3 adapter for guest-list upload, scheduled import, archive and error reports, with tests
- [ ] 4.3 Audit every scheduled method, record the verdict, enable the Catalog lock provider and add locks where needed
- [ ] 4.4 Replace SockJS with WebSocket, add broker heartbeats, verify the waiting room with two Ticketing replicas

## 5. Verification
- [ ] 5.1 `./mvnw -B -ntp clean verify` (or `scripts/mvnw-docker.sh`) and the service boundary gates
- [ ] 5.2 Web lint, test and build
- [ ] 5.3 Isolated distributed E2E: `pwsh -File scripts/e2e/run.ps1 -Build`
- [ ] 5.4 No released Flyway migration or contract file changed
