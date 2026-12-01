-- Admin-editable business settings. Environment values stay the defaults until a value is saved.
CREATE TABLE business_settings (
    key text PRIMARY KEY,
    value jsonb NOT NULL,
    updated_by uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
-- Append-only audit of every change.
CREATE TABLE business_setting_changes (
    id uuid PRIMARY KEY,
    key text NOT NULL,
    old_value jsonb,
    new_value jsonb NOT NULL,
    changed_by uuid NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX business_setting_changes_key_idx ON business_setting_changes (key, changed_at DESC);

-- Per-organization permission to publish performances. The deployment-wide override stays available for fixtures.
CREATE TABLE organization_sales_permissions (
    organization_id uuid PRIMARY KEY,
    enabled boolean NOT NULL,
    updated_by uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE organization_sales_permission_changes (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL,
    old_enabled boolean,
    new_enabled boolean NOT NULL,
    changed_by uuid NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX organization_sales_permission_changes_idx ON organization_sales_permission_changes (organization_id, changed_at DESC);
