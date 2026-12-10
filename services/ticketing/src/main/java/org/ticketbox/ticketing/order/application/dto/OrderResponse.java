package org.ticketbox.ticketing.order.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record OrderResponse(
        UUID id,
        UUID concertId,
        String concertTitle,
        String status,
        BigDecimal totalAmount,
        String paymentUrl,
        OffsetDateTime expiresAt,
        OffsetDateTime createdAt,
        List<OrderItemResponse> items,
        @JsonInclude(JsonInclude.Include.NON_NULL) UUID performanceId,
        @JsonInclude(JsonInclude.Include.NON_NULL) UUID eventId,
        @JsonInclude(JsonInclude.Include.NON_NULL) String performanceTitle,
        @JsonInclude(JsonInclude.Include.NON_NULL) String performanceVenueName,
        @JsonInclude(JsonInclude.Include.NON_NULL) OffsetDateTime performanceStartsAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) String referenceCode,
        /** Payment time (null until paid), provider (null until a payment attempt) and, for admins only, the buyer account. */
        @JsonInclude(JsonInclude.Include.NON_NULL) OffsetDateTime paidAt,
        @JsonInclude(JsonInclude.Include.NON_NULL) String provider,
        @JsonInclude(JsonInclude.Include.NON_NULL) UUID buyerId,
        /** ISO 4217 code; every order is priced in VND today. */
        @JsonInclude(JsonInclude.Include.NON_NULL) String currency) {

    public static final String CURRENCY = "VND";

    public OrderResponse withAdminFacts(OffsetDateTime paidAt, String provider, UUID buyerId) {
        return new OrderResponse(id, concertId, concertTitle, status, totalAmount, paymentUrl, expiresAt, createdAt,
                items, performanceId, eventId, performanceTitle, performanceVenueName, performanceStartsAt,
                referenceCode, paidAt, provider, buyerId, CURRENCY);
    }

    /** Organizer responses never carry the buyer's checkout link. */
    public OrderResponse withoutPaymentUrl() {
        return new OrderResponse(id, concertId, concertTitle, status, totalAmount, null, expiresAt, createdAt,
                items, performanceId, eventId, performanceTitle, performanceVenueName, performanceStartsAt,
                referenceCode, paidAt, provider, buyerId, currency);
    }
}
