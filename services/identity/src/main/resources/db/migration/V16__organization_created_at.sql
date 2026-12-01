-- Creation time of an organization, shown in the admin directory. Existing rows take their approval time.
ALTER TABLE organizations ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
UPDATE organizations o SET created_at = COALESCE(
    (SELECT min(a.created_at) FROM organization_audit a WHERE a.organization_id = o.id), o.created_at);
