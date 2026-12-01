CREATE TABLE organization_support_sessions (
    id uuid PRIMARY KEY,
    organization_id uuid NOT NULL REFERENCES organizations(id),
    admin_id uuid NOT NULL REFERENCES users(id),
    started_at timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX organization_support_sessions_org_seen_idx
    ON organization_support_sessions (organization_id, last_seen_at DESC);
CREATE INDEX organization_support_sessions_admin_org_seen_idx
    ON organization_support_sessions (admin_id, organization_id, last_seen_at DESC);
