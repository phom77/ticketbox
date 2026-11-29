package org.ticketbox.ticketing.reporting.application.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Admin dashboard payloads. Amounts are VND; no fee or commission figures exist. */
public final class InsightsResponses {
    private InsightsResponses() {}

    /** {@code sold} is net tickets (sales minus refunds); {@code soldLast7Days} is net tickets in the last 7 days. */
    public record SellThrough(UUID performanceId, long capacity, long sold, long held, BigDecimal sellThrough,
                              long soldLast7Days) {}

    public record ProviderHealth(String provider, Counts initiated, Counts succeeded, Counts failed, Counts unknown,
                                 Counts abandoned) {}

    public record Counts(long count, long amount) {}

    public record PaymentHealth(LocalDate from, LocalDate to, String timezone, List<ProviderHealth> providers) {}

    public record OrganizationStats(UUID organizationId, long liveEvents, long orders, long netSales) {}
}
