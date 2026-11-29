-- Removes the legacy demo concerts seeded by V2__demo_seed.sql and every Ticketing row that depends on them.
-- The native demo catalogue is created through the APIs by scripts/seed/demo.mjs instead.
CREATE TEMPORARY TABLE demo_seed_concerts (id uuid PRIMARY KEY) ON COMMIT DROP;
INSERT INTO demo_seed_concerts(id)
SELECT '70000000-0000-0000-0000-000000000001'::uuid
UNION ALL
SELECT ('10000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid FROM generate_series(1, 20) AS n;

CREATE TEMPORARY TABLE demo_seed_orders ON COMMIT DROP AS
SELECT id FROM orders WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
CREATE TEMPORARY TABLE demo_seed_tickets ON COMMIT DROP AS
SELECT id FROM tickets WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
CREATE TEMPORARY TABLE demo_seed_intents ON COMMIT DROP AS
SELECT intent_id FROM ticketing_payment_intents WHERE order_id IN (SELECT id FROM demo_seed_orders);

-- Performance stock exists only if a seed concert was republished through the performance flow. Seats point at
-- order lines, so they go before the orders.
DELETE FROM performance_hold_items WHERE performance_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM performance_hold_requests WHERE performance_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM performance_seats WHERE performance_id IN (SELECT id FROM demo_seed_concerts);

DELETE FROM checkin_ticket_outbox WHERE ticket_id IN (SELECT id FROM demo_seed_tickets);
DELETE FROM ticket_transfers
WHERE ticket_id IN (SELECT id FROM demo_seed_tickets) OR new_ticket_id IN (SELECT id FROM demo_seed_tickets);
DELETE FROM tickets WHERE concert_id IN (SELECT id FROM demo_seed_concerts);

DELETE FROM event_disruption_refunds
WHERE order_id IN (SELECT id FROM demo_seed_orders)
   OR operation_id IN (SELECT id FROM event_disruptions WHERE concert_id IN (SELECT id FROM demo_seed_concerts));
DELETE FROM event_disruption_notices
WHERE operation_id IN (SELECT id FROM event_disruptions WHERE concert_id IN (SELECT id FROM demo_seed_concerts));
DELETE FROM refund_requests WHERE order_id IN (SELECT id FROM demo_seed_orders);
DELETE FROM order_refunds WHERE order_id IN (SELECT id FROM demo_seed_orders);
DELETE FROM payment_reconciliation
WHERE order_id IN (SELECT id FROM demo_seed_orders) OR intent_id IN (SELECT intent_id FROM demo_seed_intents);
DELETE FROM ticketing_payment_inbox WHERE intent_id IN (SELECT intent_id FROM demo_seed_intents);
DELETE FROM ticketing_payment_intents WHERE order_id IN (SELECT id FROM demo_seed_orders);
DELETE FROM sales_ledger WHERE order_id IN (SELECT id FROM demo_seed_orders);
DELETE FROM order_events WHERE order_id IN (SELECT id FROM demo_seed_orders);
DELETE FROM orders WHERE id IN (SELECT id FROM demo_seed_orders);

DELETE FROM ticket_holds WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM purchase_guards WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM event_disruptions WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM performance_holds WHERE performance_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM performance_offers
WHERE performance_id IN (SELECT id FROM demo_seed_concerts)
   OR id IN (SELECT id FROM ticket_types WHERE concert_id IN (SELECT id FROM demo_seed_concerts));
DELETE FROM performance_groups WHERE performance_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM ticket_types WHERE concert_id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM performance_sales WHERE id IN (SELECT id FROM demo_seed_concerts);
DELETE FROM concerts WHERE id IN (SELECT id FROM demo_seed_concerts);
