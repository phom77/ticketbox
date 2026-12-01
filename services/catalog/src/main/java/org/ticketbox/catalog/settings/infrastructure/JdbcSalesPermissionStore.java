package org.ticketbox.catalog.settings.infrastructure;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.ticketbox.catalog.settings.application.port.SalesPermissionStore;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

@Repository
class JdbcSalesPermissionStore implements SalesPermissionStore {
    private final JdbcTemplate jdbc;

    JdbcSalesPermissionStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<Stored> find(UUID organizationId) {
        return jdbc.query("SELECT enabled, updated_by, updated_at FROM organization_sales_permissions WHERE organization_id = ?",
                (rs, row) -> new Stored(rs.getBoolean("enabled"), rs.getObject("updated_by", UUID.class),
                        rs.getObject("updated_at", OffsetDateTime.class)), organizationId).stream().findFirst();
    }

    @Override
    public void save(UUID organizationId, boolean enabled, UUID actor) {
        jdbc.update("""
                INSERT INTO organization_sales_permission_changes (id, organization_id, old_enabled, new_enabled, changed_by)
                VALUES (?, ?, (SELECT enabled FROM organization_sales_permissions WHERE organization_id = ?), ?, ?)
                """, UUID.randomUUID(), organizationId, organizationId, enabled, actor);
        jdbc.update("""
                INSERT INTO organization_sales_permissions (organization_id, enabled, updated_by, updated_at)
                VALUES (?, ?, ?, now())
                ON CONFLICT (organization_id) DO UPDATE SET enabled = EXCLUDED.enabled,
                    updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at
                """, organizationId, enabled, actor);
    }
}
