package org.ticketbox.ticketing.order.application.port;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.UUID;

/** What Ticketing keeps about tickets emails sent again: the tickets that can be sent and each resend request. */
public interface OrderTicketResends {
    boolean hasValidTickets(UUID orderId);

    /**
     * Records a resend unless the order was resent within {@code minimumGap}; concurrent requests for one order
     * are serialized. Returns false when it is too soon.
     */
    boolean reserve(UUID orderId, UUID actorId, String reason, OffsetDateTime at, Duration minimumGap);
}
