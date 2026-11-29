package org.ticketbox.catalog.performance.application;

import java.util.UUID;

/** Whether an administrator enabled an organization to publish performances. */
public interface SalesPermission {
    boolean enabled(UUID organizationId);
}
