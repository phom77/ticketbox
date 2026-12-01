package org.ticketbox.catalog.settings.application;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.catalog.performance.application.SalesPermission;
import org.ticketbox.catalog.settings.application.port.SalesPermissionStore;

import java.time.OffsetDateTime;
import java.util.Arrays;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** Which organizations may publish performances. Saved permissions add to the deployment-wide allow list. */
@Service
public class OrganizationSalesPermissions implements SalesPermission {
    public record Permission(UUID organizationId, boolean enabled, boolean effective, UUID updatedBy,
                             OffsetDateTime updatedAt) {}

    private final SalesPermissionStore store;
    private final Set<String> deploymentAllowed;

    public OrganizationSalesPermissions(
            SalesPermissionStore store,
            @Value("${ticketbox.performance-sales.organizations:}") String organizations) {
        this.store = store;
        deploymentAllowed = Arrays.stream(organizations.split(",")).map(String::trim)
                .collect(Collectors.toUnmodifiableSet());
    }

    @Override
    @Transactional(readOnly = true)
    public boolean enabled(UUID organizationId) {
        return store.find(organizationId).map(SalesPermissionStore.Stored::enabled).orElse(false);
    }

    @Transactional(readOnly = true)
    public Permission get(UUID organizationId) {
        return view(organizationId, store.find(organizationId).orElse(null));
    }

    @Transactional
    public Permission set(UUID organizationId, boolean enabled, UUID actor) {
        store.save(organizationId, enabled, actor);
        return get(organizationId);
    }

    private Permission view(UUID organizationId, SalesPermissionStore.Stored stored) {
        boolean saved = stored != null && stored.enabled();
        boolean viaDeployment = deploymentAllowed.contains("*") || deploymentAllowed.contains(organizationId.toString());
        return new Permission(organizationId, saved, saved || viaDeployment,
                stored == null ? null : stored.updatedBy(), stored == null ? null : stored.updatedAt());
    }
}
