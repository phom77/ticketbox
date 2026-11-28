package org.ticketbox.ticketing.reporting.application.port;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** The platform's VND per USD rate used to display sales reports in USD. History is kept. */
public interface ExchangeRateStore {
    record Rate(UUID id, BigDecimal vndPerUsd, LocalDate effectiveFrom, OffsetDateTime createdAt) {}

    /** The newest rate whose effective date is not after {@code today}, or null when none applies. */
    Rate current(LocalDate today);

    /** All rates, newest effective date first. */
    List<Rate> history(int limit);

    Rate insert(BigDecimal vndPerUsd, LocalDate effectiveFrom, UUID actor);
}
