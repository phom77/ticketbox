-- Native performances tell Catalog when their sellable stock reaches zero and when it returns.
-- Held stock is not sold out: a hold can still expire. Blocked seats never count either way.
CREATE TABLE performance_availability_outbox (
    performance_id uuid PRIMARY KEY REFERENCES performance_sales(id),
    sold_out boolean NOT NULL,
    version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
    delivered_version bigint NOT NULL DEFAULT 0 CHECK (delivered_version >= 0)
);

CREATE FUNCTION refresh_performance_availability(target uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    sold boolean;
BEGIN
    SELECT NOT (
            EXISTS (SELECT 1 FROM performance_groups WHERE performance_id = target AND kind = 'GA'
                    AND available + held > 0)
         OR EXISTS (SELECT 1 FROM performance_seats WHERE performance_id = target
                    AND status IN ('AVAILABLE', 'HELD')))
        AND (EXISTS (SELECT 1 FROM performance_groups WHERE performance_id = target AND kind = 'GA'
                     AND allocated > 0)
         OR EXISTS (SELECT 1 FROM performance_seats WHERE performance_id = target AND status = 'ALLOCATED'))
    INTO sold;
    -- A performance never sold out has no row; only record the first sell-out and later changes.
    UPDATE performance_availability_outbox SET sold_out = sold, version = version + 1
    WHERE performance_id = target AND sold_out IS DISTINCT FROM sold;
    IF sold AND NOT FOUND THEN
        INSERT INTO performance_availability_outbox(performance_id, sold_out) VALUES (target, true)
        ON CONFLICT (performance_id) DO NOTHING;
    END IF;
END $$;

CREATE FUNCTION publish_performance_availability() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    target uuid;
BEGIN
    FOR target IN SELECT DISTINCT performance_id FROM changed LOOP
        PERFORM refresh_performance_availability(target);
    END LOOP;
    RETURN NULL;
END $$;

CREATE TRIGGER performance_group_availability AFTER UPDATE ON performance_groups
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_performance_availability();
CREATE TRIGGER performance_seat_availability AFTER UPDATE ON performance_seats
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION publish_performance_availability();
