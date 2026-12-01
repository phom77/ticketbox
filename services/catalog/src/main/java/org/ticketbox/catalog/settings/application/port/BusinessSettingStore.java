package org.ticketbox.catalog.settings.application.port;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

/** Persistence of admin-edited business settings with an append-only change history. */
public interface BusinessSettingStore {
    record Stored(String value, UUID updatedBy, OffsetDateTime updatedAt) {}

    Map<String, Stored> all();

    /** Saves the value and appends the change to the audit history in one step. */
    void save(String key, String value, UUID actor);
}
