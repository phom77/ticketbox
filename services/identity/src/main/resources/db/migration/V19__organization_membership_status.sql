-- A member manager can deactivate a membership in one organization without locking the account elsewhere.
ALTER TABLE organization_members ADD COLUMN active boolean NOT NULL DEFAULT true;
