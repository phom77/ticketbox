package org.ticketbox.ticketing.reporting.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.ticketing.application.error.AppException;
import org.ticketbox.ticketing.application.error.ErrorCode;
import org.ticketbox.ticketing.reporting.application.dto.InsightsResponses.Counts;
import org.ticketbox.ticketing.reporting.application.dto.InsightsResponses.OrganizationStats;
import org.ticketbox.ticketing.reporting.application.dto.InsightsResponses.PaymentHealth;
import org.ticketbox.ticketing.reporting.application.dto.InsightsResponses.ProviderHealth;
import org.ticketbox.ticketing.reporting.application.dto.InsightsResponses.SellThrough;
import org.ticketbox.ticketing.reporting.application.port.InsightsStore;
import org.ticketbox.ticketing.reporting.application.port.SalesReportStore;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Dashboard figures for platform admins (the product owner's admin redesign). */
@Service
@Transactional(readOnly = true)
public class InsightsService {
    public static final int MAX_PERFORMANCES = 100;
    static final int MAX_PERIOD_DAYS = 366;

    private final SalesReportStore sales;
    private final InsightsStore insights;

    public InsightsService(SalesReportStore sales, InsightsStore insights) {
        this.sales = sales;
        this.insights = insights;
    }

    /** One row per distinct requested performance that exists, in request order. */
    public List<SellThrough> sellThrough(List<UUID> performanceIds, OffsetDateTime now) {
        var ids = new LinkedHashSet<>(performanceIds == null ? List.<UUID>of() : performanceIds);
        if (ids.size() > MAX_PERFORMANCES) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.invalid-request");
        }
        Map<UUID, Long> capacity = sales.capacities(ids);
        Map<UUID, Long> net = sales.netTickets(null, ids);
        Map<UUID, Long> held = insights.held(ids, now);
        Map<UUID, Long> recent = insights.netTicketsSince(ids, now.minusDays(7));
        return ids.stream().filter(capacity::containsKey).map(id -> {
            long cap = capacity.get(id);
            long sold = net.getOrDefault(id, 0L);
            return new SellThrough(id, cap, sold, held.getOrDefault(id, 0L), rate(sold, cap),
                    recent.getOrDefault(id, 0L));
        }).toList();
    }

    public PaymentHealth paymentHealth(LocalDate from, LocalDate to) {
        if (from == null || to == null || from.isAfter(to)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.sales.invalid-period");
        }
        if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_PERIOD_DAYS) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.sales.period-too-long", MAX_PERIOD_DAYS);
        }
        var zone = SalesReportService.DEFAULT_ZONE;
        var rows = insights.paymentHealth(from.atStartOfDay(zone).toOffsetDateTime(),
                to.plusDays(1).atStartOfDay(zone).toOffsetDateTime());
        return new PaymentHealth(from, to, zone.getId(), rows.stream().map(row -> new ProviderHealth(row.provider(),
                new Counts(row.initiated(), row.initiatedAmount()), new Counts(row.succeeded(), row.succeededAmount()),
                new Counts(row.failed(), row.failedAmount()), new Counts(row.unknown(), row.unknownAmount()),
                new Counts(row.abandoned(), row.abandonedAmount()))).toList());
    }

    /** Live events now and orders and net sales over the 30 days up to {@code now}. */
    public List<OrganizationStats> organizationStats(OffsetDateTime now) {
        return insights.organizationActivity(now, now.minusDays(30)).stream().map(row -> new OrganizationStats(
                row.organizationId(), row.liveEvents(), row.orders(), row.netSales())).toList();
    }

    private static BigDecimal rate(long part, long total) {
        if (total <= 0) {
            return BigDecimal.ZERO.setScale(1);
        }
        return BigDecimal.valueOf(Math.max(part, 0)).multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(total), 1, RoundingMode.HALF_UP);
    }
}
