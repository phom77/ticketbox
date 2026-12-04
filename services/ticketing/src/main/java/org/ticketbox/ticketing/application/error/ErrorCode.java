package org.ticketbox.ticketing.application.error;

import lombok.Getter;

@Getter
public enum ErrorCode {
    INVALID_REQUEST("error.invalid-request"),
    VALIDATION_FAILED("error.validation-failed"),
    UNAUTHENTICATED("error.unauthenticated"),
    UNAUTHORIZED("error.unauthorized"),
    RESOURCE_NOT_FOUND("error.resource-not-found"),
    INTERNAL_SERVER_ERROR("error.internal-server-error"),
    SUPPORT_SOURCE_UNAVAILABLE("error.service-unavailable"),
    REFUND_CONFLICT("error.order.refund-not-eligible"),

    DUPLICATE_IDEMPOTENCY_KEY("error.duplicate-idempotency-key"),
    EMAIL_ALREADY_EXISTS("error.email-already-exists"),
    PERFORMANCE_CONFLICT("error.performance.conflict"),
    TICKET_SOLD_OUT("error.ticket-sold-out"),
    TICKET_LIMIT_EXCEEDED("error.ticket-limit-exceeded"),
    PAYMENT_GATEWAY_UNAVAILABLE("error.payment-gateway-unavailable"),
    AI_PROVIDER_UNAVAILABLE("error.ai-provider-unavailable"),
    IMAGE_STORAGE_UNAVAILABLE("error.image-storage-unavailable"),
    ARTIST_BIO_JOB_NOT_READY("error.artist-bio-job-not-ready"),
    ARTIST_BIO_ALREADY_EXISTS("error.artist-bio-already-exists"),

    INVALID_STATUS_TRANSITION("error.invalid-status-transition"),
    CONCERT_NOT_DELETABLE("error.concert-not-deletable"),
    CONCERT_HAS_TICKET_TYPES("error.concert-has-ticket-types"),
    INVALID_DATE("error.invalid-date"),

    RATE_LIMIT_EXCEEDED("error.rate-limit-exceeded"),
    REDIS_UNAVAILABLE("error.redis-unavailable"),

    CONCERT_NOT_FOUND("error.concert-not-found"),
    CONCERT_NOT_COMPLETED("error.concert-not-completed"),
    CONCERT_NOT_ON_SALE("error.concert-not-on-sale"),
    TICKET_TYPE_NOT_IN_CONCERT("error.ticket-type-not-in-concert"),
    SALE_NOT_OPEN("error.sale-not-open"),
    ORDER_NOT_FOUND("error.order-not-found"),
    TICKET_NOT_FOUND("error.ticket-not-found"),

    TRANSFER_NOT_ALLOWED("error.transfer.not-allowed"),
    TRANSFER_NOT_PENDING("error.transfer.not-pending"),
    TRANSFER_NOT_FOUND("error.transfer.not-found"),
    TRANSFER_RECIPIENT_NOT_FOUND("error.transfer.recipient-unknown"),

    REFUND_REQUEST_NOT_ALLOWED("error.refund-request.not-allowed"),
    REFUND_REQUEST_NOT_OPEN("error.refund-request.not-open"),
    REFUND_REQUEST_NOT_FOUND("error.refund-request.not-found"),

    TICKETS_NOT_RESENDABLE("error.order.tickets-not-resendable"),
    RESEND_TOO_SOON("error.order.resend-too-soon"),
    NOTIFICATIONS_UNAVAILABLE("error.order.notifications-unavailable"),

    STATEMENT_NOT_FINAL("error.statement.not-ended"),
    STATEMENT_PROFILE_UNAVAILABLE("error.statement.profile-unavailable");

    private final String messageKey;

    ErrorCode(String messageKey) {
        this.messageKey = messageKey;
    }
}
