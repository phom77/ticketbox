package org.ticketbox.catalog.performance.infrastructure;

import static org.ticketbox.catalog.performance.infrastructure.JdbcWorkspaceOperationsStore.CURRENT_REVIEW;
import static org.ticketbox.catalog.performance.infrastructure.JdbcWorkspaceOperationsStore.EVENT_ROWS;
import static org.ticketbox.catalog.performance.infrastructure.JdbcWorkspaceOperationsStore.PERFORMANCE_STATUS;
import static org.ticketbox.catalog.performance.infrastructure.JdbcWorkspaceOperationsStore.REVIEW_STATE;
import static org.ticketbox.catalog.performance.infrastructure.JdbcWorkspaceOperationsStore.STATUS_PRIORITY;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.ticketbox.catalog.performance.application.CatalogInsightsStore;

/** One aggregate query per figure. Statuses reuse the SQL of the admin directories so counts match their filters. */
@Repository
public class JdbcCatalogInsightsStore implements CatalogInsightsStore {
    /** Event status as the directory computes it: the highest-priority status of its performances. */
    private static final String EVENT_STATUS_COUNTS = """
            SELECT status, count(*) AS total FROM (
                SELECT COALESCE((SELECT s FROM unnest(%s) WITH ORDINALITY AS priority(s, rank)
                                 WHERE s = ANY(rollup.statuses) ORDER BY rank LIMIT 1), 'DRAFT') AS status
            """.formatted(STATUS_PRIORITY) + EVENT_ROWS + ") events_by_status GROUP BY status";
    private static final String PERFORMANCE_STATUS_COUNTS = "SELECT status, count(*) AS total FROM (SELECT "
            + PERFORMANCE_STATUS.formatted(REVIEW_STATE) + " AS status FROM catalog_performance_view p "
            + CURRENT_REVIEW + ") performances_by_status GROUP BY status";
    /** A performance counts as upcoming while it is released, not cancelled or completed, and still ahead. */
    private static final String TOTALS = """
            SELECT
                (SELECT count(*) FROM events) AS events,
                (SELECT count(*) FROM performances) AS performances,
                (SELECT count(DISTINCT e.organization_id) FROM catalog_event_view e JOIN catalog_performance_view p
                    ON p.event_id = e.id WHERE e.organization_id IS NOT NULL AND p.status <> 'DRAFT') AS organizations,
                count(*) FILTER (WHERE p.starts_at >= CURRENT_TIMESTAMP AND p.starts_at < CURRENT_TIMESTAMP + interval '7 days'
                    AND p.status NOT IN ('DRAFT', 'CANCELLED', 'COMPLETED')) AS next7,
                count(*) FILTER (WHERE p.starts_at >= CURRENT_TIMESTAMP AND p.starts_at < CURRENT_TIMESTAMP + interval '30 days'
                    AND p.status NOT IN ('DRAFT', 'CANCELLED', 'COMPLETED')) AS next30
            FROM catalog_performance_view p
            """;
    /** The first publication of an event is its earliest sale snapshot, or release of a legacy concert review. */
    private static final String SERIES = """
            SELECT kind, CAST(date_trunc('%1$s', moment AT TIME ZONE :zone) AS date) AS bucket, count(*) AS total FROM (
                SELECT 'CREATED' AS kind, e.created_at AS moment FROM events e
                UNION ALL
                SELECT 'PUBLISHED', min(t.moment) FROM (
                    SELECT performance_id, published_at AS moment FROM performance_sale_publications
                    UNION ALL
                    SELECT p.id, r.released_at FROM concert_publication_reviews r
                        JOIN performances p ON p.legacy_concert_id = r.concert_id WHERE r.released_at IS NOT NULL
                ) t JOIN performances p ON p.id = t.performance_id GROUP BY p.event_id
                UNION ALL
                SELECT 'STARTING', p.starts_at FROM catalog_performance_view p
                    WHERE p.status NOT IN ('DRAFT', 'CANCELLED') AND p.starts_at IS NOT NULL
            ) moments
            WHERE moment >= :from AND moment < :to
            GROUP BY kind, bucket
            """;
    private final NamedParameterJdbcTemplate jdbc;

    public JdbcCatalogInsightsStore(JdbcTemplate jdbc) {
        this.jdbc = new NamedParameterJdbcTemplate(jdbc);
    }

    @Override
    public Map<Lifecycle, Long> eventsByLifecycle() {
        return counts(EVENT_STATUS_COUNTS);
    }

    @Override
    public Map<Lifecycle, Long> performancesByLifecycle() {
        return counts(PERFORMANCE_STATUS_COUNTS);
    }

    @Override
    public Totals totals() {
        return jdbc.getJdbcOperations().queryForObject(TOTALS, (row, index) -> new Totals(row.getLong("events"),
                row.getLong("performances"), row.getLong("organizations"),
                new Upcoming(row.getLong("next7"), row.getLong("next30"))));
    }

    @Override
    public List<SeriesPoint> series(OffsetDateTime from, OffsetDateTime to, Bucket bucket, String zone) {
        var args = new MapSqlParameterSource().addValue("from", from).addValue("to", to).addValue("zone", zone);
        Map<LocalDate, long[]> byBucket = new LinkedHashMap<>();
        jdbc.query(SERIES.formatted(bucket == Bucket.WEEK ? "week" : "day"), args, row -> {
            long[] counts = byBucket.computeIfAbsent(row.getObject("bucket", LocalDate.class), key -> new long[3]);
            int index = switch (row.getString("kind")) {
                case "CREATED" -> 0;
                case "PUBLISHED" -> 1;
                default -> 2;
            };
            counts[index] = row.getLong("total");
        });
        return byBucket.entrySet().stream()
                .map(entry -> new SeriesPoint(entry.getKey(), entry.getValue()[0], entry.getValue()[1], entry.getValue()[2]))
                .toList();
    }

    private Map<Lifecycle, Long> counts(String sql) {
        Map<Lifecycle, Long> counts = new EnumMap<>(Lifecycle.class);
        for (Lifecycle lifecycle : Lifecycle.values()) {
            counts.put(lifecycle, 0L);
        }
        jdbc.getJdbcOperations().query(sql, row -> {
            counts.put(Lifecycle.valueOf(row.getString("status")), row.getLong("total"));
        });
        return counts;
    }
}
