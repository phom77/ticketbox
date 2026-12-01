# Design

## Values per service (non-secret only)

| Service | Values |
|---|---|
| Catalog | publication allowlist for new performances (`TICKETBOX_PERFORMANCE_SALES_ORGANIZATIONS`: all, none, or organization ids), artist-bio AI provider name, poster storage configured |
| Ticketing | payment profile, waiting-room adaptive queue enabled and presence TTL, hold duration and other checkout timing already in config, USD rate is served by its existing endpoint |
| Payment | providers available (MOCK, MOMO, VNPAY) with configured yes/no and sandbox/production mode where known |
| Notification | email delivery configured, sender address, reminder schedule if configured |
| Identity | password reset links configured, session/token lifetimes |

Each value: `{key, value, source}` where `source` is the environment variable or property name. Response `{service, values[]}`, `Cache-Control: no-store`.

## Rules

- Only role ADMIN, through each service's existing `/api/admin/**` protection and platform-access check.
- Allow-list the fields explicitly in code. Never serialize a configuration object wholesale.
- A test per service asserts that secret-bearing properties (keys, secrets, tokens, passwords, URLs with credentials, JDBC URLs) are absent from the response.
- Frontend support/terms URLs come from the web build (`VITE_SUPPORT_URL`, `VITE_TERMS_URL`).
- The refund escalation threshold (3 days) is a web constant and is shown as such.
