package org.ticketbox.ticketing.issuance.infrastructure;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.ticketbox.ticketing.issuance.application.port.TicketStatusAudit;

import java.util.UUID;

@Repository
class JdbcTicketStatusAudit implements TicketStatusAudit {
    private final JdbcTemplate jdbc;

    JdbcTicketStatusAudit(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void record(UUID ticketId, UUID orderItemId, String fromStatus, String toStatus, String reason,
            UUID actorId, String actorRole) {
        jdbc.update("""
                INSERT INTO ticket_status_changes(ticket_id, order_id, from_status, to_status, reason, actor_id, actor_role)
                VALUES (?, (SELECT order_id FROM order_items WHERE id = ?), ?, ?, ?, ?, ?)
                """, ticketId, orderItemId, fromStatus, toStatus, reason, actorId, actorRole);
    }
}
