
-- The local default applies when RUNTIME_DB_PASSWORD is not set.
\set runtime_password 'checkin-runtime-local-only'
\getenv runtime_password RUNTIME_DB_PASSWORD
CREATE USER checkin_runtime PASSWORD :'runtime_password';
GRANT CONNECT ON DATABASE ticketbox_checkin TO checkin_runtime;
GRANT USAGE ON SCHEMA public TO checkin_runtime;
GRANT CREATE ON SCHEMA public TO checkin_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE checkin_owner IN SCHEMA public GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO checkin_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE checkin_owner IN SCHEMA public GRANT USAGE,SELECT,UPDATE ON SEQUENCES TO checkin_runtime;
