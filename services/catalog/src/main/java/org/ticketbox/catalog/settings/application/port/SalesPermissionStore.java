package org.ticketbox.catalog.settings.application.port;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

public interface SalesPermissionStore {
    record Stored(boolean enabled, UUID updatedBy, OffsetDateTime updatedAt) {}

    Optional<Stored> find(UUID organizationId);

    /** Saves the permission and appends the change to the audit history. */
    void save(UUID organizationId, boolean enabled, UUID actor);
}
