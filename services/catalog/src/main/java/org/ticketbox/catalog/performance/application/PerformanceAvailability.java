package org.ticketbox.catalog.performance.application;

import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Applies Ticketing's sold-out signal. Ticketing owns stock, so Catalog only mirrors the outcome as the
 * stored SOLD_OUT status, and only between the published states ON_SALE and SOLD_OUT.
 */
@Service
public class PerformanceAvailability {
    private final PerformanceAvailabilityStore store;

    public PerformanceAvailability(PerformanceAvailabilityStore store) {
        this.store = store;
    }

    /** Returns the handled version, which is the acknowledgment. Stale and duplicate signals change nothing. */
    @Transactional
    public long apply(UUID performanceId, long version, boolean soldOut) {
        if (version < 1) throw new IllegalArgumentException("version must be positive");
        if (store.record(performanceId, version, soldOut)) store.applySoldOut(performanceId, soldOut);
        return version;
    }
}
