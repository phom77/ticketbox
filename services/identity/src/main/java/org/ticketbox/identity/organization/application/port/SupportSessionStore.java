package org.ticketbox.identity.organization.application.port;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface SupportSessionStore {
    record SupportSession(UUID id, UUID adminId, String adminName, String adminEmail,
                          Instant startedAt, Instant lastSeenAt) {}

    /**
     * Records activity of a platform admin in an organization: extends the latest session when it is recent,
     * otherwise starts a new one. Runs in its own transaction and never throws.
     */
    void touch(UUID adminId, UUID organizationId);

    List<SupportSession> list(UUID organizationId, int page, int size);
}
