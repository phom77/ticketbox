package org.ticketbox.ticketing.order.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.ticketing.application.error.AppException;
import org.ticketbox.ticketing.application.error.ErrorCode;
import org.ticketbox.ticketing.order.application.port.OrderPort;
import org.ticketbox.ticketing.order.application.port.OrderRepository;
import org.ticketbox.ticketing.order.application.port.OrderTicketNotifier;
import org.ticketbox.ticketing.order.application.port.OrderTicketResends;
import org.ticketbox.ticketing.order.domain.Order;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Support sends a buyer's tickets email again. Only the notification command is published again: payment
 * completion and ticket issuance are never re-run, so the order and its tickets do not change.
 */
@Service
public class OrderTicketResendService {
    static final int REASON_MAX = 500;
    static final Duration MINIMUM_GAP = Duration.ofMinutes(2);

    private final OrderRepository orders;
    private final OrderPort orderPort;
    private final OrderTicketResends resends;
    private final OrderTicketNotifier notifier;

    public OrderTicketResendService(OrderRepository orders, OrderPort orderPort, OrderTicketResends resends,
            OrderTicketNotifier notifier) {
        this.orders = orders;
        this.orderPort = orderPort;
        this.resends = resends;
        this.notifier = notifier;
    }

    /** Returns when the resend was requested. */
    @Transactional
    public OffsetDateTime resend(UUID orderId, UUID actorId, String reason) {
        String trimmed = reason == null ? "" : reason.strip();
        if (trimmed.isEmpty() || trimmed.length() > REASON_MAX) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.invalid-request");
        }
        Order order = orders.findById(orderId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_NOT_FOUND, "error.order-not-found"));
        if (!notifier.available()) {
            throw new AppException(ErrorCode.NOTIFICATIONS_UNAVAILABLE, "error.order.notifications-unavailable");
        }
        if (order.getStatus() != Order.Status.PAID || !resends.hasValidTickets(orderId)) {
            throw new AppException(ErrorCode.TICKETS_NOT_RESENDABLE, "error.order.tickets-not-resendable");
        }
        var view = orderPort.findNotificationViewByOrderId(orderId)
                .orElseThrow(() -> new AppException(ErrorCode.ORDER_NOT_FOUND, "error.order-not-found"));
        OffsetDateTime now = OffsetDateTime.now();
        if (!resends.reserve(orderId, actorId, trimmed, now, MINIMUM_GAP)) {
            throw new AppException(ErrorCode.RESEND_TOO_SOON, "error.order.resend-too-soon");
        }
        notifier.resend(view, now);
        return now;
    }
}
