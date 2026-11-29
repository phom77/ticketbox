package org.ticketbox.catalog.support;

import java.nio.charset.StandardCharsets;
import javax.sql.DataSource;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

/**
 * Reloads the legacy demo rows from the released V2 seed after the schema is fully migrated. A later migration
 * removes those rows from real databases, but several tests still use them as fixtures against the current schema.
 */
public final class LegacyDemoSeed {
    private LegacyDemoSeed() {}

    public static void load(DataSource dataSource) {
        try (var connection = dataSource.getConnection()) {
            // The dump empties search_path, which later triggers and functions rely on.
            String seed = new ClassPathResource("db/migration/V2__demo_seed.sql")
                    .getContentAsString(StandardCharsets.UTF_8)
                    .replace("'search_path', ''", "'search_path', 'public'");
            // The seed predates the guard that freezes ticket types of a published concert (V3).
            seed = "ALTER TABLE public.ticket_types DISABLE TRIGGER sale_edit_guard;\n" + seed
                    + "\nALTER TABLE public.ticket_types ENABLE TRIGGER sale_edit_guard;\n";
            ScriptUtils.executeSqlScript(connection, new ByteArrayResource(seed.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception failure) {
            throw new IllegalStateException("Could not reload the legacy demo seed", failure);
        }
    }

    /** Spring Boot migration strategy: migrate to the latest version, then reload the seed. */
    public static FlywayMigrationStrategy afterMigrate() {
        return flyway -> {
            flyway.migrate();
            load(flyway.getConfiguration().getDataSource());
        };
    }
}
