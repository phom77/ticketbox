package org.ticketbox.ticketing.reporting.application.port;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Read models behind the admin dashboard: stock pressure, payment health and organization activity. */
public interface InsightsStore {
    /** Tickets currently held (not yet paid) per performance. */
    Map<UUID, Long> held(Collection<UUID> performanceIds, OffsetDateTime now);

    /** Net tickets (sales minus refunds) recorded since {@code since}, per performance. */
    Map<UUID, Long> netTicketsSince(Collection<UUID> performanceIds, OffsetDateTime since);

    /**
     * Orders whose latest payment attempt began in the period, grouped by the attempt's provider. {@code unknown}
     * counts unpaid orders whose payment result is unresolved; {@code abandoned} counts expired orders.
     */
    record ProviderHealth(String provider, long initiated, long initiatedAmount, long succeeded, long succeededAmount,
                          long failed, long failedAmount, long unknown, long unknownAmount, long abandoned,
                          long abandonedAmount) {}

    List<ProviderHealth> paymentHealth(OffsetDateTime from, OffsetDateTime to);

    record OrganizationActivity(UUID organizationId, long liveEvents, long orders, long netSales) {}

    /** Live events now, plus orders and net sales (VND) recorded since {@code since}; organizations with activity only. */
    List<OrganizationActivity> organizationActivity(OffsetDateTime now, OffsetDateTime since);
}
