# Editable business settings and System status

## Why

Admin Settings dumps environment variable names, internal intervals and connection details, and its Payments section fails with a 500. Business values an operator needs to change (unpaid order expiry, refund escalation, waiting-room capacity, support links) are hard-coded or need a redeploy. The product owner chose editable business settings plus a plain-language System status (29 November 2026). This supersedes the read-only scope of `admin-platform-settings`.

## What Changes

- Each owning service stores its editable settings in a new `business_settings` table (key, JSON value, updated_by, updated_at) with an append-only `business_setting_changes` audit. Environment values remain the defaults until an admin saves a value.
- Admin API per service: `GET /api/admin/business-settings/{service}` and `PUT /api/admin/business-settings/{service}/{key}` with typed validation. Settings:
  - Ticketing: `order.unpaidExpiry` (5–60 min), `queue.shoppingSession` (5–30 min), `queue.openBefore` (0–24 h), `queue.admissionCapacity` (1–500), `queue.globalAdmissionCapacity` (1–5000), `refunds.escalationDays` (1–30).
  - Notification: `email.senderName`, `email.senderAddress` (valid email).
  - Catalog: `site.supportUrl`, `site.termsUrl` (https URLs), exposed publicly at `GET /api/catalog/site-settings` for the buyer web.
  - Catalog: per-organization sales permission (`organization_sales_permissions`), edited on the organization page; `TICKETBOX_PERFORMANCE_SALES_ORGANIZATIONS=*` stays as a fixture override.
- Runtime readers fetch the value per use with a short cache (≤ 30 s) instead of startup fields. Changes apply to new orders, sessions and requests only.
- `GET /api/admin/system-status` per service returns health checks (`OK`, `NOT_CONFIGURED`, `DEGRADED`) with a code the web turns into plain language: email delivery, payment providers, poster and logo storage, artist-bio AI, password reset. No env names, hosts or ports.
- Remove the read-only `/api/admin/settings/{service}` endpoints and the dead Ticketing payment values. The payment 500 disappears with them.
- Web: Settings with two tabs, Business settings (grouped forms, units, inline validation, saved-by and saved-at) and System status.

## Capabilities

### New Capabilities

- `admin-business-settings`: editable, audited business settings and a System status.

### Removed

- `admin-platform-settings` read-only overview.

## Impact

- Ticketing, Notification, Catalog: migrations, settings stores, controllers, readers, tests.
- Identity, Payment: system-status endpoints only.
- Gateway routes; `docs/api.md`; Web Settings page and buyer support links.
