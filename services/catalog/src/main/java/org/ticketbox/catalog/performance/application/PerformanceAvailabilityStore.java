package org.ticketbox.catalog.performance.application;

import java.util.UUID;

/** Inbox of the sold-out signals Ticketing sends for native performances. */
public interface PerformanceAvailabilityStore {
    /** Records the signal when its version is newer than the stored one; false when it is stale or a replay. */
    boolean record(UUID performanceId, long version, boolean soldOut);

    /** Moves a native performance between ON_SALE and SOLD_OUT; any other status is left untouched. */
    void applySoldOut(UUID performanceId, boolean soldOut);
}
