-- Native performances tell Catalog when their sellable stock reaches zero and when it returns.
-- Sold out means no available or held place and at least one allocated place, over GA groups and
-- assigned seats. Held stock is not sold out: a hold can still expire. Blocked seats never count.
--
-- Checkout must not pay for this signal. Stock statements only append the touched performance to
-- performance_availability_dirty (no unique key, no foreign key, no shared row to lock). The
-- publisher later recomputes each dirty performance from committed stock under a per-performance
-- advisory lock that only sweepers take. Evaluating inside the stock transaction would read the
-- other buyers' uncommitted rows as still sellable, so two buyers taking the last places of
-- different groups or seats at once would never record the sell-out.
CREATE TABLE performance_availability_outbox (
    performance_id uuid PRIMARY KEY REFERENCES performance_sales(id),
    sold_out boolean NOT NULL,
    version bigint NOT NULL DEFAULT 1 CHECK (version > 0),
    delivered_version bigint NOT NULL DEFAULT 0 CHECK (delivered_version >= 0)
);

CREATE TABLE performance_availability_dirty (
    id bigserial PRIMARY KEY,
    performance_id uuid NOT NULL
);

CREATE FUNCTION refresh_performance_availability(target uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    sold boolean;
BEGIN
    -- Serializes sweepers per performance; the queries below take a new snapshot after the wait.
    PERFORM pg_advisory_xact_lock(hashtextextended('performance-availability:' || target::text, 0));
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

-- Claims committed dirty marks and recomputes their performances in id order, so concurrent
-- sweepers take advisory locks in the same order. Returns the number of performances refreshed.
CREATE FUNCTION sweep_performance_availability(batch integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
    targets uuid[];
    target uuid;
BEGIN
    WITH claimed AS (
        DELETE FROM performance_availability_dirty WHERE id IN (
            SELECT id FROM performance_availability_dirty ORDER BY id LIMIT batch FOR UPDATE SKIP LOCKED)
        RETURNING performance_id)
    SELECT array_agg(DISTINCT performance_id ORDER BY performance_id) INTO targets FROM claimed;
    IF targets IS NULL THEN
        RETURN 0;
    END IF;
    FOREACH target IN ARRAY targets LOOP
        PERFORM refresh_performance_availability(target);
    END LOOP;
    RETURN cardinality(targets);
END $$;

CREATE FUNCTION mark_inserted_performance_availability() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO performance_availability_dirty(performance_id) SELECT DISTINCT performance_id FROM changed;
    RETURN NULL;
END $$;

CREATE FUNCTION mark_group_availability() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO performance_availability_dirty(performance_id)
    SELECT DISTINCT n.performance_id FROM changed n JOIN previous o ON o.performance_id = n.performance_id AND o.id = n.id
    WHERE (o.available, o.held, o.allocated, o.kind) IS DISTINCT FROM (n.available, n.held, n.allocated, n.kind);
    RETURN NULL;
END $$;

CREATE FUNCTION mark_seat_availability() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO performance_availability_dirty(performance_id)
    SELECT DISTINCT n.performance_id FROM changed n JOIN previous o ON o.performance_id = n.performance_id AND o.id = n.id
    WHERE o.status IS DISTINCT FROM n.status;
    RETURN NULL;
END $$;

CREATE TRIGGER performance_group_availability AFTER UPDATE ON performance_groups
    REFERENCING OLD TABLE AS previous NEW TABLE AS changed
    FOR EACH STATEMENT EXECUTE FUNCTION mark_group_availability();
CREATE TRIGGER performance_seat_availability AFTER UPDATE ON performance_seats
    REFERENCING OLD TABLE AS previous NEW TABLE AS changed
    FOR EACH STATEMENT EXECUTE FUNCTION mark_seat_availability();
CREATE TRIGGER performance_group_added AFTER INSERT ON performance_groups
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION mark_inserted_performance_availability();
CREATE TRIGGER performance_seat_added AFTER INSERT ON performance_seats
    REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION mark_inserted_performance_availability();

-- Performances already sold out before this migration are signalled on the first sweep.
INSERT INTO performance_availability_dirty(performance_id) SELECT id FROM performance_sales;
