package org.ticketbox.ticketing.infrastructure.integration.notification;

import com.ticketbox.shared.event.RemoteNotificationRequested;

import org.ticketbox.ticketing.order.application.port.OrderNotificationView;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.UUID;

/** The {@code ticketing.order-confirmed} notification command, shared by payment completion and ticket resend. */
final class OrderConfirmedCommand {
    static final String TYPE = "ticketing.order-confirmed";

    private OrderConfirmedCommand() {}

    static RemoteNotificationRequested of(OrderNotificationView order, UUID eventId, BigDecimal amount, UUID userId,
            OffsetDateTime occurredAt) {
        var payload = new HashMap<String, Object>();
        payload.put("orderId", order.orderId());
        if (order.referenceCode() != null) payload.put("orderReference", order.referenceCode());
        payload.put("amount", amount);
        payload.put("concertTitle", order.concertTitle());
        payload.put("eventDate", order.eventDate());
        payload.put("items", order.items());
        return new RemoteNotificationRequested(1, TYPE, eventId, order.orderId(), userId, occurredAt,
                eventId.toString(), payload);
    }
}
