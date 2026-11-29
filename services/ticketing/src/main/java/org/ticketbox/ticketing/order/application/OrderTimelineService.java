package org.ticketbox.ticketing.order.application;

import com.fasterxml.jackson.annotation.JsonInclude;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.ticketing.application.error.AppException;
import org.ticketbox.ticketing.application.error.ErrorCode;
import org.ticketbox.ticketing.order.application.port.OrderDeliveryStatus;
import org.ticketbox.ticketing.order.application.port.OrderRepository;
import org.ticketbox.ticketing.order.application.port.OrderTimelineStore;
import org.ticketbox.ticketing.payment.application.port.PaymentGatewayClient;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * The admin order timeline: what Ticketing recorded (order events, ticket issuance, ticket status changes) merged with
 * refund cases from Payment and email delivery from Notification. A remote source that is down is left out so the
 * rest of the timeline still loads.
 */
@Service
public class OrderTimelineService {
    private static final Logger log = LoggerFactory.getLogger(OrderTimelineService.class);

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Entry(OffsetDateTime at, String kind, String detail, String actor) {}

    private final OrderRepository orders;
    private final OrderTimelineStore store;
    private final OrderDeliveryStatus delivery;
    private final Optional<PaymentGatewayClient> payment;

    public OrderTimelineService(OrderRepository orders, OrderTimelineStore store, OrderDeliveryStatus delivery,
            Optional<PaymentGatewayClient> payment) {
        this.orders = orders;
        this.store = store;
        this.delivery = delivery;
        this.payment = payment;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public List<Entry> timeline(UUID orderId) {
        if (orders.findById(orderId).isEmpty()) {
            throw new AppException(ErrorCode.ORDER_NOT_FOUND, "error.order-not-found");
        }
        List<Entry> entries = new ArrayList<>();
        store.rows(orderId).forEach(row -> entries.add(new Entry(row.at(), row.kind(), row.detail(), row.actor())));
        try {
            payment.ifPresent(provider -> provider.support(orderId).cases().forEach(review -> entries.add(new Entry(
                    review.occurredAt() != null ? review.occurredAt() : review.recordedAt(), "REFUND_CASE",
                    review.state() + " " + review.amount(), null))));
        } catch (RuntimeException e) {
            log.warn("Order timeline for {} is missing refund cases: {}", orderId, e.toString());
        }
        try {
            delivery.emails(orderId).forEach(email -> entries.add(new Entry(email.updatedAt(), "EMAIL", email.status(),
                    null)));
        } catch (RuntimeException e) {
            log.warn("Order timeline for {} is missing email delivery: {}", orderId, e.toString());
        }
        entries.removeIf(entry -> entry.at() == null);
        entries.sort(Comparator.comparing(Entry::at));
        return entries;
    }
}
