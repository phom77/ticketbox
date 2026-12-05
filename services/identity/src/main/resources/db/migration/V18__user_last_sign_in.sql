-- Time of the account's latest successful sign-in, shown in the admin user directory.
ALTER TABLE users ADD COLUMN last_sign_in_at timestamptz;
