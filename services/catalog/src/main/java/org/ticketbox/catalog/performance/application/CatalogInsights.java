package org.ticketbox.catalog.performance.application;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.error.ErrorCode;
import org.ticketbox.catalog.performance.application.CatalogInsightsStore.*;

/** Platform event and concert analytics. Sales and ticket figures belong to Ticketing and are not repeated here. */
@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class CatalogInsights {
    static final ZoneId REPORT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final int MAX_DAYS = 366;
    private static final int DEFAULT_DAYS = 30;
    private final CatalogInsightsStore store;

    public CatalogInsights(CatalogInsightsStore store) {
        this.store = store;
    }

    public record Report(String timezone, LocalDate from, LocalDate to, Bucket groupBy, OffsetDateTime generatedAt,
                         Map<Lifecycle, Long> eventsByLifecycle, Map<Lifecycle, Long> performancesByStatus,
                         Totals totals, List<SeriesPoint> series) {}

    /** The period is inclusive on both dates in the reporting timezone; it defaults to the last 30 days. */
    public Report report(LocalDate from, LocalDate to, Bucket groupBy) {
        LocalDate end = to == null ? LocalDate.now(REPORT_ZONE) : to;
        LocalDate start = from == null ? end.minusDays(DEFAULT_DAYS - 1) : from;
        Bucket bucket = groupBy == null ? Bucket.DAY : groupBy;
        if (start.isAfter(end) || ChronoUnit.DAYS.between(start, end) + 1 > MAX_DAYS || start.getYear() < 1 || end.getYear() > 9998) {
            throw new AppException(ErrorCode.INVALID_DATE, "error.performance.invalid-operations-period");
        }
        var counts = store.series(start.atStartOfDay(REPORT_ZONE).toOffsetDateTime(),
                end.plusDays(1).atStartOfDay(REPORT_ZONE).toOffsetDateTime(), bucket, REPORT_ZONE.getId());
        Map<LocalDate, SeriesPoint> byBucket = new LinkedHashMap<>();
        counts.forEach(point -> byBucket.put(point.bucketStart(), point));
        List<SeriesPoint> series = new ArrayList<>();
        LocalDate cursor = bucket == Bucket.WEEK ? start.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)) : start;
        while (!cursor.isAfter(end)) {
            series.add(byBucket.getOrDefault(cursor, new SeriesPoint(cursor, 0, 0, 0)));
            cursor = bucket == Bucket.WEEK ? cursor.plusWeeks(1) : cursor.plusDays(1);
        }
        return new Report(REPORT_ZONE.getId(), start, end, bucket, OffsetDateTime.now(REPORT_ZONE),
                store.eventsByLifecycle(), store.performancesByLifecycle(), store.totals(), series);
    }
}
