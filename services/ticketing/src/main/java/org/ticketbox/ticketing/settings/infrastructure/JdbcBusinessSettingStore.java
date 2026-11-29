package org.ticketbox.ticketing.settings.infrastructure;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.ticketbox.ticketing.settings.application.port.BusinessSettingStore;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Repository
class JdbcBusinessSettingStore implements BusinessSettingStore {
    private final JdbcTemplate jdbc;

    JdbcBusinessSettingStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<String, Stored> all() {
        Map<String, Stored> values = new HashMap<>();
        jdbc.query("SELECT key, value #>> '{}' AS value, updated_by, updated_at FROM business_settings", rs -> {
            values.put(rs.getString("key"), new Stored(Long.parseLong(rs.getString("value")),
                    rs.getObject("updated_by", UUID.class), rs.getObject("updated_at", OffsetDateTime.class)));
        });
        return values;
    }

    @Override
    public void save(String key, long value, UUID actor) {
        jdbc.update("""
                INSERT INTO business_setting_changes (id, key, old_value, new_value, changed_by)
                VALUES (?, ?, (SELECT value FROM business_settings WHERE key = ?), to_jsonb(?::bigint), ?)
                """, UUID.randomUUID(), key, key, value, actor);
        jdbc.update("""
                INSERT INTO business_settings (key, value, updated_by, updated_at)
                VALUES (?, to_jsonb(?::bigint), ?, now())
                ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by,
                    updated_at = EXCLUDED.updated_at
                """, key, value, actor);
    }
}
