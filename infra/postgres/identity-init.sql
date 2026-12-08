
-- The local default applies when RUNTIME_DB_PASSWORD is not set.
\set runtime_password 'identity-runtime-local-only'
\getenv runtime_password RUNTIME_DB_PASSWORD
CREATE USER identity_runtime PASSWORD :'runtime_password';
GRANT CONNECT ON DATABASE ticketbox_identity TO identity_runtime;
GRANT USAGE ON SCHEMA public TO identity_runtime;
GRANT CREATE ON SCHEMA public TO identity_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE identity_owner IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO identity_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE identity_owner IN SCHEMA public GRANT USAGE,SELECT,UPDATE ON SEQUENCES TO identity_runtime;
