package org.ticketbox.ticketing.order.infrastructure.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.ticketbox.ticketing.order.application.port.OrderTicketResends;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.UUID;

@Repository
class JdbcOrderTicketResends implements OrderTicketResends {
    private final JdbcTemplate jdbc;

    JdbcOrderTicketResends(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean hasValidTickets(UUID orderId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM tickets t JOIN order_items i ON i.id = t.order_item_id
                                WHERE i.order_id = ? AND t.status = 'VALID')
                """, Boolean.class, orderId));
    }

    @Override
    public boolean reserve(UUID orderId, UUID actorId, String reason, OffsetDateTime at, Duration minimumGap) {
        jdbc.query("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", rs -> {}, "order-ticket-email:" + orderId);
        Boolean recent = jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM order_ticket_email_resends WHERE order_id = ? AND requested_at > ?)
                """, Boolean.class, orderId, at.minus(minimumGap));
        if (Boolean.TRUE.equals(recent)) return false;
        jdbc.update("INSERT INTO order_ticket_email_resends(order_id, actor_id, reason, requested_at) VALUES (?,?,?,?)",
                orderId, actorId, reason, at);
        return true;
    }
}
