package org.ticketbox.catalog.performance.infrastructure;

/**
 * The one SQL rule set for the lifecycle and sales badges that every admin read returns. A caller joins
 * {@link #lateral} after a performance aliased {@code p} and reads {@code badge.lifecycle} and {@code badge.sales}.
 */
final class PerformanceBadges {
    /** Hours a performance without an end time is assumed to last. */
    private static final String DEFAULT_DURATION = "interval '4 hours'";
    /** Orders performances so the first one is the earliest not ended or cancelled, else the latest. */
    static final String MOST_RELEVANT = """
            (badge.lifecycle IN ('ENDED', 'CANCELLED')),
            CASE WHEN badge.lifecycle NOT IN ('ENDED', 'CANCELLED') THEN p.starts_at END ASC NULLS LAST,
            p.starts_at DESC NULLS LAST, p.id""";

    private PerformanceBadges() {}

    /**
     * @param asOf SQL expression for the evaluation instant
     * @param reviewState SQL expression for the latest release review state of {@code p}, or null
     */
    static String lateral(String asOf, String reviewState) {
        return """
                CROSS JOIN LATERAL (
                    SELECT lc.lifecycle,
                        CASE
                            WHEN lc.lifecycle IN ('DRAFT', 'IN_REVIEW', 'CANCELLED') OR p.status = 'DRAFT'
                                OR p.sales_suspended OR %1$s < p.sale_start_at THEN 'NOT_ON_SALE'
                            WHEN %1$s >= p.sale_end_at OR lc.lifecycle = 'ENDED' THEN 'SALES_CLOSED'
                            WHEN p.status = 'SOLD_OUT' THEN 'SOLD_OUT'
                            ELSE 'ON_SALE'
                        END AS sales
                    FROM (SELECT CASE
                            WHEN p.status = 'CANCELLED' THEN 'CANCELLED'
                            WHEN p.status = 'DRAFT' THEN CASE %2$s
                                WHEN 'SUBMITTED' THEN 'IN_REVIEW'
                                WHEN 'SCHEDULED' THEN 'SCHEDULED'
                                ELSE 'DRAFT' END
                            WHEN p.status = 'COMPLETED'
                                OR %1$s >= COALESCE(p.ends_at, p.starts_at + %3$s) THEN 'ENDED'
                            WHEN p.starts_at <= %1$s THEN 'LIVE'
                            ELSE 'SCHEDULED'
                        END AS lifecycle) lc
                ) badge
                """.formatted(asOf, reviewState == null ? "NULL" : reviewState, DEFAULT_DURATION);
    }
}
