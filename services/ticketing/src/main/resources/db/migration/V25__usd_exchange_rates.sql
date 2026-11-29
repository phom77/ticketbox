-- Platform-set USD display rate for sales reports. Rows are append-only history; amounts elsewhere stay in VND.
CREATE TABLE usd_exchange_rates (
    id uuid PRIMARY KEY,
    vnd_per_usd numeric(12,2) NOT NULL CHECK (vnd_per_usd > 0),
    effective_from date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid
);
CREATE INDEX usd_exchange_rates_effective_idx ON usd_exchange_rates (effective_from DESC, created_at DESC);
