# Design

- **Ownership.** A setting lives in the service whose behaviour it changes. No shared settings service.
- **Storage.** `business_settings(key text primary key, value jsonb not null, updated_by uuid not null, updated_at timestamptz not null)` and `business_setting_changes(id, key, old_value, new_value, changed_by, changed_at)`.
- **Reading.** A `BusinessSettings` component per service resolves `stored value ?? configured default`, caches for 30 seconds and is evicted locally on save. Multi-instance staleness is bounded by the cache TTL.
- **Applied at use.** Ticketing computes `expires_at` for new orders and session TTLs for new sessions from the current value; existing orders keep their stored expiry. `queue.adaptiveEnabled` stays a deployment flag because it changes bean wiring.
- **Escalation.** The refund escalation value is served to the web (`GET /api/admin/business-settings/ticketing`) and used by the support queue count, removing the frontend constant.
- **Validation.** Each key has a type, unit and range; errors return `400` with the field and allowed range.
- **System status.** Checks are computed from configuration presence and provider availability, never secrets.
