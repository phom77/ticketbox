-- Removes the legacy demo concerts seeded by V2__demo_seed.sql and every Check-in row that depends on them.
-- The native demo catalogue is created through the APIs by scripts/seed/demo.mjs instead.
CREATE TEMPORARY TABLE demo_seed_concerts (id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO demo_seed_concerts(id)
SELECT '70000000-0000-0000-0000-000000000001'::uuid
UNION ALL
SELECT ('10000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid FROM generate_series(1, 20) AS n;

CREATE TEMPORARY TABLE demo_seed_tickets ON COMMIT DROP AS
SELECT id FROM tickets WHERE concert_id IN (SELECT id FROM demo_seed_concerts);

DELETE FROM admission_outbox WHERE ticket_id IN (SELECT id FROM demo_seed_tickets);
DELETE FROM checkin_logs WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM batch_logs WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM guest_list_staging WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM guest_lists WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM staff_admission_assignments WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM tickets WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
-- Tickets point at their refund case, so the cases go after them.
DELETE FROM checkin_refund_cases WHERE ticket_ids && ARRAY(SELECT id FROM demo_seed_tickets);
DELETE FROM ticket_types WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM concerts WHERE id IN (SELECT id FROM demo_seed_concerts);
