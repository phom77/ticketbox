-- Removes the legacy demo concerts seeded by V2__demo_seed.sql and every Catalog row that depends on them.
-- The native demo catalogue is created through the APIs by scripts/seed/demo.mjs instead.
CREATE TEMPORARY TABLE demo_seed_concerts (id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO demo_seed_concerts(id)
SELECT '70000000-0000-0000-0000-000000000001'::uuid
UNION ALL
SELECT ('10000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid FROM generate_series(1, 20) AS n;

CREATE TEMPORARY TABLE demo_seed_events ON COMMIT DROP AS
SELECT id FROM events WHERE legacy_concert_id IN (SELECT id FROM demo_seed_concerts);
CREATE TEMPORARY TABLE demo_seed_performances ON COMMIT DROP AS
SELECT id FROM performances
WHERE legacy_concert_id IN (SELECT id FROM demo_seed_concerts) OR event_id IN (SELECT id FROM demo_seed_events);

DELETE FROM performance_disruption_requests WHERE performance_id IN (SELECT id FROM demo_seed_performances);
DELETE FROM performance_disruptions WHERE performance_id IN (SELECT id FROM demo_seed_performances);
DELETE FROM performance_sales_pauses WHERE performance_id IN (SELECT id FROM demo_seed_performances);
DELETE FROM event_disruptions WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM artist_pdf_jobs
WHERE concert_id IN (SELECT id FROM demo_seed_concerts) OR event_id IN (SELECT id FROM demo_seed_events);
-- The edit guard and the outbox trigger fire only for live edits of a concert, not for retiring it.
ALTER TABLE ticket_types DISABLE TRIGGER sale_edit_guard;
ALTER TABLE ticket_types DISABLE TRIGGER ticket_type_configuration;
DELETE FROM ticket_types WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
ALTER TABLE ticket_types ENABLE TRIGGER sale_edit_guard;
ALTER TABLE ticket_types ENABLE TRIGGER ticket_type_configuration;
DELETE FROM events WHERE id IN (SELECT id FROM demo_seed_events);
DELETE FROM concerts WHERE id IN (SELECT id FROM demo_seed_concerts);
-- Deleting a concert queues a fresh sale configuration row, so the outbox is cleaned last.
DELETE FROM sale_config_outbox WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
