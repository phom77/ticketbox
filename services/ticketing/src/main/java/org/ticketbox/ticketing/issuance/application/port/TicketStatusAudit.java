package org.ticketbox.ticketing.issuance.application.port;

import java.util.UUID;

/** Append-only record of who changed a ticket's status, when, from what and why. */
public interface TicketStatusAudit {
    void record(UUID ticketId, UUID orderItemId, String fromStatus, String toStatus, String reason, UUID actorId,
            String actorRole);
}
