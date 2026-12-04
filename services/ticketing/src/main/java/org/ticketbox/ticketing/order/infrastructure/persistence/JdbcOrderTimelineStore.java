package org.ticketbox.ticketing.order.infrastructure.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.ticketing.order.application.port.OrderTimelineStore;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Repository
class JdbcOrderTimelineStore implements OrderTimelineStore {
    private final JdbcTemplate jdbc;

    JdbcOrderTimelineStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** One snapshot across the reads. */
    @Override
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<Row> rows(UUID orderId) {
        List<Row> rows = new ArrayList<>();
        jdbc.query("""
                SELECT e.recorded_at, e.event_type, o.payment_provider
                  FROM order_events e JOIN orders o ON o.id = e.order_id
                 WHERE e.order_id = ?
                """, (r) -> {
                    String type = r.getString("event_type");
                    String provider = r.getString("payment_provider");
                    boolean paymentEvent = type.equals("OrderPaymentInitiated") || type.equals("OrderPaid");
                    rows.add(new Row(r.getObject("recorded_at", OffsetDateTime.class), kind(type),
                            paymentEvent ? provider : null, null));
                }, orderId);
        jdbc.query("""
                SELECT min(t.issued_at) AS issued_at, count(*) AS tickets
                  FROM tickets t JOIN order_items i ON i.id = t.order_item_id
                 WHERE i.order_id = ? HAVING count(*) > 0
                """, (r) -> {
                    rows.add(new Row(r.getObject("issued_at", OffsetDateTime.class), "TICKETS_ISSUED",
                            r.getLong("tickets") + " tickets", null));
                }, orderId);
        jdbc.query("""
                SELECT c.changed_at, c.from_status, c.to_status, c.reason, c.actor_id, c.actor_role,
                       COALESCE(t.reference_code, c.ticket_id::text) AS ticket
                  FROM ticket_status_changes c LEFT JOIN tickets t ON t.id = c.ticket_id
                 WHERE c.order_id = ?
                """, (r) -> {
                    String reason = r.getString("reason");
                    String actor = r.getString("actor_id");
                    rows.add(new Row(r.getObject("changed_at", OffsetDateTime.class), "TICKET_STATUS_CHANGED",
                            r.getString("ticket") + " " + r.getString("from_status") + " -> " + r.getString("to_status")
                                    + (reason == null ? "" : ": " + reason),
                            actor == null ? r.getString("actor_role") : actor));
                }, orderId);
        jdbc.query("""
                SELECT requested_at, actor_id, reason FROM order_ticket_email_resends WHERE order_id = ?
                """, (r) -> {
                    rows.add(new Row(r.getObject("requested_at", OffsetDateTime.class), "TICKET_EMAIL_RESENT",
                            r.getString("reason"), r.getString("actor_id")));
                }, orderId);
        return rows;
    }

    private static String kind(String eventType) {
        return switch (eventType) {
            case "OrderCreated" -> "ORDER_CREATED";
            case "OrderImported" -> "ORDER_IMPORTED";
            case "OrderPaymentInitiated" -> "PAYMENT_INITIATED";
            case "OrderPaid" -> "PAID";
            case "OrderExpired" -> "EXPIRED";
            case "OrderCancelled" -> "CANCELLED";
            case "OrderRefunded" -> "REFUNDED";
            default -> eventType.replaceFirst("^Order", "").replaceAll("([a-z])([A-Z])", "$1_$2").toUpperCase();
        };
    }
}
