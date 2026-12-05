package org.ticketbox.ticketing.reporting.application.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Sales report payloads. Money fields are null, and therefore absent from the JSON, unless the caller holds the
 * FINANCE grant.
 */
public final class SalesReportResponses {
    private SalesReportResponses() {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Scope(String type, UUID eventId, UUID performanceId, String name) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Summary(Scope scope, LocalDate from, LocalDate to, String timezone, boolean provisional,
                          long ticketsSold, long ticketsRefunded, long netTickets, long orders, Long capacity,
                          BigDecimal sellThrough, Long grossSales, Long refunds, Long netSales, Summary previous) {
        public Summary(Scope scope, LocalDate from, LocalDate to, String timezone, boolean provisional,
                       long ticketsSold, long ticketsRefunded, long netTickets, long orders, Long capacity,
                       BigDecimal sellThrough, Long grossSales, Long refunds, Long netSales) {
            this(scope, from, to, timezone, provisional, ticketsSold, ticketsRefunded, netTickets, orders, capacity,
                    sellThrough, grossSales, refunds, netSales, null);
        }

        /** The same figures for the preceding period of equal length. */
        public Summary withPrevious(Summary previous) {
            return new Summary(scope, from, to, timezone, provisional, ticketsSold, ticketsRefunded, netTickets,
                    orders, capacity, sellThrough, grossSales, refunds, netSales, previous);
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record TrendBucket(LocalDateTime start, long ticketsSold, long ticketsRefunded, long netTickets,
                              long orders, Long grossSales, Long refunds, Long netSales) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Trend(String groupBy, String timezone, LocalDate from, LocalDate to, boolean provisional,
                        List<TrendBucket> buckets) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record BreakdownRow(UUID key, UUID performanceId, UUID eventId, String label, String detail,
                               String performanceTitle, OffsetDateTime startsAt, boolean provisional,
                               long ticketsSold, long ticketsRefunded, long netTickets, long orders, Long capacity,
                               BigDecimal sellThrough, Long grossSales, Long refunds, Long netSales) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Breakdown(String by, String timezone, LocalDate from, LocalDate to, boolean provisional,
                            List<BreakdownRow> rows) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record PerformanceStatus(UUID performanceId, UUID eventId, String title, OffsetDateTime startsAt,
                                    long netTickets, Long capacity, BigDecimal sellThrough) {}

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record EventProgress(UUID eventId, long netTickets, Long capacity, BigDecimal sellThrough) {}

    public record PerformanceOption(UUID id, String title, OffsetDateTime startsAt, String timezone) {}

    public record EventOption(UUID eventId, String title, List<PerformanceOption> performances) {}

    public record EventPage(List<EventOption> content, int page, int size, boolean hasMore) {}

    /** Everything an export contains: the same figures the screen shows. */
    public record Report(Summary summary, Trend trend, Breakdown performances, Breakdown offers,
                         Breakdown organizations, Breakdown events, Breakdown providers) {
        public Report(Summary summary, Trend trend, Breakdown performances, Breakdown offers) {
            this(summary, trend, performances, offers, null, null, null);
        }
    }
}
