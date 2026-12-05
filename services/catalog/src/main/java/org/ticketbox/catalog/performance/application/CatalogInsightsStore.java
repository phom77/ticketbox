package org.ticketbox.catalog.performance.application;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/** Read-only platform aggregates over events and performances, for the admin dashboard and reports. */
public interface CatalogInsightsStore {
    /** The lifecycle states of the admin event directory; a performance uses the same set. */
    enum Lifecycle { DRAFT, IN_REVIEW, CHANGES_REQUESTED, SCHEDULED, ON_SALE, SOLD_OUT, PAST, CANCELLED }

    enum Bucket { DAY, WEEK }

    record Upcoming(long next7Days, long next30Days) {}

    record Totals(long events, long performances, long organizationsWithPublishedEvent, Upcoming upcomingPerformances) {}

    /** Counts of one bucket, identified by its first local date. Missing buckets have no rows. */
    record SeriesPoint(LocalDate bucketStart, long eventsCreated, long eventsPublished, long performancesStarting) {}

    /** Events by their directory status, counting each event once. Every state is present, with zero when empty. */
    Map<Lifecycle, Long> eventsByLifecycle();

    Map<Lifecycle, Long> performancesByLifecycle();

    Totals totals();

    /** Sparse counts for the half-open instant range, bucketed by local date in the given zone. */
    List<SeriesPoint> series(OffsetDateTime from, OffsetDateTime to, Bucket bucket, String zone);
}
