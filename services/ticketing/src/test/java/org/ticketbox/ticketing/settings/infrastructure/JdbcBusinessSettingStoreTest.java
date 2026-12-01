package org.ticketbox.ticketing.settings.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

@Testcontainers
class JdbcBusinessSettingStoreTest {
    @Container static final PostgreSQLContainer<?> DB = new PostgreSQLContainer<>("postgres:16-alpine");

    @Test
    void savesValuesAndAppendsEveryChangeToTheHistory() throws Exception {
        var jdbc = new JdbcTemplate(new DriverManagerDataSource(DB.getJdbcUrl(), DB.getUsername(), DB.getPassword()));
        jdbc.execute(Files.readString(Path.of("src/main/resources/db/migration/V27__business_settings.sql")));
        var store = new JdbcBusinessSettingStore(jdbc);
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();

        assertThat(store.all()).isEmpty();
        store.save("order.unpaidExpiry", 20, first);
        store.save("order.unpaidExpiry", 30, second);

        var stored = store.all().get("order.unpaidExpiry");
        assertThat(stored.value()).isEqualTo(30);
        assertThat(stored.updatedBy()).isEqualTo(second);
        assertThat(jdbc.queryForList("SELECT old_value::text AS o, new_value::text AS n FROM business_setting_changes ORDER BY changed_at, n"))
                .extracting(r -> r.get("o") + "->" + r.get("n"))
                .containsExactlyInAnyOrder("null->20", "20->30");
    }
}
