-- Support staff resend a paid order's tickets email; each resend is kept for the order timeline and the
-- two-minute spacing rule.
CREATE TABLE order_ticket_email_resends (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id     uuid NOT NULL REFERENCES orders (id) ON DELETE CASCADE,
    actor_id     uuid NOT NULL,
    reason       varchar(500) NOT NULL,
    requested_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX order_ticket_email_resends_order_idx ON order_ticket_email_resends (order_id, requested_at DESC);
