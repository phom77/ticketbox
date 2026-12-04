package org.ticketbox.ticketing.infrastructure.integration.notification;

import com.ticketbox.shared.event.PaymentCompletedEvent;

import lombok.RequiredArgsConstructor;

import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class PaymentNotificationPublisher {
    private final ConfirmedMessagePublisher publisher;
    private final org.ticketbox.ticketing.order.application.port.OrderPort orders;

    @org.springframework.beans.factory.annotation.Value("${ticketbox.notifications.mode:embedded}")
    private String mode;

    public void publish(PaymentCompletedEvent event) {
        if ("remote".equals(mode)) {
            var order = orders.findNotificationViewByOrderId(event.orderId()).orElseThrow();
            var envelope = OrderConfirmedCommand.of(order, event.eventId(), event.amount(), event.userId(),
                    event.occurredAt());
            publisher.publish("notification.commands.v1", envelope, event.eventId().toString());
        } else {
            publisher.publish(
                    RabbitMqNames.PAYMENT_SUCCEEDED_ROUTING_KEY, event, event.eventId().toString());
        }
    }
}
