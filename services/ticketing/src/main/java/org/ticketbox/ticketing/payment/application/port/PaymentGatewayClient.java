package org.ticketbox.ticketing.payment.application.port;

import org.ticketbox.ticketing.application.port.payment.PaymentIntent;
import org.ticketbox.ticketing.application.port.payment.PaymentSnapshot;

import java.util.*;

public interface PaymentGatewayClient {
    PaymentSnapshot submit(PaymentIntent intent);

    List<String> availableProviders();

    /** Allow-listed, non-secret provider settings as {@code key}, {@code value}, {@code source} maps. */
    List<Map<String, String>> settings();

    void mock(UUID order, boolean success);

    Map webhook(String provider, Map<String, String> body);

    Object reviews();

    PaymentSupport support(UUID order);

    org.ticketbox.ticketing.order.application.port.OrderSupportQueue.Page pendingRefunds(int page, int size);

    Object review(UUID order, Map<String, Object> body);

    record PaymentSupport(Attempt attempt, List<Review> cases) {}
    record Attempt(String state, String provider, long requestedAmount, String transactionId, java.time.OffsetDateTime verifiedAt) {}
    /** {@code origin} is BUYER or POSTPONEMENT for cases opened from a buyer refund request, null for operator cases. */
    record Review(UUID id, String state, long amount, String externalReference, java.time.OffsetDateTime recordedAt,
                  UUID requestedBy, UUID approvedBy, java.time.OffsetDateTime occurredAt, String origin,
                  UUID refundRequestId) {
        public Review(UUID id, String state, long amount, String externalReference, java.time.OffsetDateTime recordedAt,
                      UUID requestedBy, UUID approvedBy, java.time.OffsetDateTime occurredAt) {
            this(id, state, amount, externalReference, recordedAt, requestedBy, approvedBy, occurredAt, null, null);
        }
    }
}
