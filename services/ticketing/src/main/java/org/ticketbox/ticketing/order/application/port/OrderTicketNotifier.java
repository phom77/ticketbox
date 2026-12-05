package org.ticketbox.ticketing.order.application.port;

import java.time.OffsetDateTime;

/** Asks Notification to send an order's tickets email again. Delivery is durable and asynchronous. */
public interface OrderTicketNotifier {
    /** False when this deployment has no Notification service to deliver the email. */
    boolean available();

    /** Publishes a new order-confirmed command (fresh id) in the caller's transaction outbox. */
    void resend(OrderNotificationView order, OffsetDateTime at);
}
