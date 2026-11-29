package org.ticketbox.ticketing.settings.application.port;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

/** Persistence of admin-edited business settings with an append-only change history. */
public interface BusinessSettingStore {
    record Stored(long value, UUID updatedBy, OffsetDateTime updatedAt) {}

    Map<String, Stored> all();

    /** Saves the value and appends the change to the audit history in one step. */
    void save(String key, long value, UUID actor);
}
