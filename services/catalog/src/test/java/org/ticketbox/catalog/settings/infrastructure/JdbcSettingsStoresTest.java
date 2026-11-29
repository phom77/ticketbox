package org.ticketbox.catalog.settings.infrastructure;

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
class JdbcSettingsStoresTest {
    @Container static final PostgreSQLContainer<?> DB = new PostgreSQLContainer<>("postgres:16-alpine");

    @Test
    void settingsAndSalesPermissionsAreStoredWithAnAppendOnlyHistory() throws Exception {
        var jdbc = new JdbcTemplate(new DriverManagerDataSource(DB.getJdbcUrl(), DB.getUsername(), DB.getPassword()));
        jdbc.execute(Files.readString(Path.of("src/main/resources/db/migration/V27__business_settings.sql")));
        UUID admin = UUID.randomUUID();

        var settings = new JdbcBusinessSettingStore(jdbc);
        settings.save("site.supportUrl", "https://a.example.test", admin);
        settings.save("site.supportUrl", "https://b.example.test", admin);
        assertThat(settings.all().get("site.supportUrl").value()).isEqualTo("https://b.example.test");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM business_setting_changes", Integer.class)).isEqualTo(2);

        var permissions = new JdbcSalesPermissionStore(jdbc);
        UUID organization = UUID.randomUUID();
        assertThat(permissions.find(organization)).isEmpty();
        permissions.save(organization, true, admin);
        permissions.save(organization, false, admin);
        assertThat(permissions.find(organization).orElseThrow().enabled()).isFalse();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM organization_sales_permission_changes", Integer.class)).isEqualTo(2);
    }
}
