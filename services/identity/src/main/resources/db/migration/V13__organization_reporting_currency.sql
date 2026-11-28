-- Display currency of the organization's sales reports. Stored amounts stay in VND.
ALTER TABLE organization_profiles
    ADD COLUMN reporting_currency varchar(3) NOT NULL DEFAULT 'VND',
    ADD CONSTRAINT organization_profile_reporting_currency CHECK (reporting_currency IN ('VND', 'USD'));
