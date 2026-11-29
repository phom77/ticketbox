-- Audit of ticket status changes made by admins and organizers: who, when, from what and why.
CREATE TABLE ticket_status_changes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id uuid NOT NULL,
    order_id uuid,
    from_status varchar(20) NOT NULL,
    to_status varchar(20) NOT NULL,
    reason text,
    actor_id uuid,
    actor_role varchar(20) NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX ticket_status_changes_ticket_idx ON ticket_status_changes(ticket_id, changed_at);
CREATE INDEX ticket_status_changes_order_idx ON ticket_status_changes(order_id, changed_at);

DO $$ BEGIN
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='ticketing_runtime') THEN
  REVOKE UPDATE,DELETE,TRUNCATE ON ticket_status_changes FROM ticketing_runtime;
 END IF;
END $$;
