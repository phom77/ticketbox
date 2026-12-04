package org.ticketbox.ticketing.infrastructure.integration.notification;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;
import org.ticketbox.ticketing.order.application.port.OrderNotificationView;
import org.ticketbox.ticketing.order.application.port.OrderTicketNotifier;

import java.time.OffsetDateTime;
import java.util.UUID;

/** Records one order-confirmed command per resend in the transaction outbox; the remote listener delivers it. */
@Component
class OrderTicketNotificationPublisher implements OrderTicketNotifier {
    private final ApplicationEventPublisher events;
    private final String mode;

    OrderTicketNotificationPublisher(ApplicationEventPublisher events,
            @Value("${ticketbox.notifications.mode:embedded}") String mode) {
        this.events = events;
        this.mode = mode;
    }

    @Override
    public boolean available() {
        return "remote".equals(mode);
    }

    @Override
    public void resend(OrderNotificationView order, OffsetDateTime at) {
        events.publishEvent(OrderConfirmedCommand.of(order, UUID.randomUUID(), order.totalAmount(), order.userId(), at));
    }
}
