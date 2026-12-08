# Admin platform settings overview

## Why

Admin Settings shows only the USD exchange rate. Every other platform setting is an environment variable read at startup, so operators cannot see how the platform is configured without shell access. The product owner chose a read-only overview plus the editable exchange rate (29 November 2026); editable platform settings are out of scope.

## What Changes

- Each service exposes a read-only, platform-admin endpoint `GET /api/admin/settings/{service}` (catalog, ticketing, payment, notification, identity) returning **non-secret** configuration only: flags, modes, lists and "configured: yes/no". Secrets, keys, tokens, passwords, hashes and connection strings are never returned.
- The gateway routes each path to its service.
- Admin Settings becomes a sectioned page: Finance (USD exchange rate, editable as today), Sales and publishing, Payments, Waiting room, Notifications, Accounts and security, Support links. Each value says where it is changed (environment variable name) and the page states that changes need a deployment.

## Capabilities

### New Capabilities

- `admin-platform-settings`: read-only platform configuration overview for admins.

## Impact

- Catalog, Ticketing, Payment, Notification, Identity: one small web controller each, tests, `docs/api.md`.
- Gateway: routes for `/api/admin/settings/{service}`.
- Web: `AdminSettingsPage`, API client, en/vi catalogs.
