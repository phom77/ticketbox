-- Latest sold-out signal received from Ticketing for each native performance (idempotent, versioned).
CREATE TABLE performance_availability_inbox (
    performance_id UUID PRIMARY KEY,
    version BIGINT NOT NULL CHECK (version > 0),
    sold_out BOOLEAN NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
