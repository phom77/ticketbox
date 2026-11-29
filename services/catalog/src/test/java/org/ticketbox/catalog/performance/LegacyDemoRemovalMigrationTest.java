package org.ticketbox.catalog.performance;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
class LegacyDemoRemovalMigrationTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Test
    void removesOnlyTheSeededLegacyConcertsAndTheirRows() {
        var source = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure().dataSource(source).target("25").load().migrate();
        var jdbc = new JdbcTemplate(source);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM concerts", Integer.class)).isEqualTo(21);

        // A concert and a native event that are not part of the seed must survive.
        UUID other = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO concerts(id,title,venue_name,venue_address,event_date,created_by)
                VALUES (?, 'Real legacy concert', 'Room', 'Address', now(), ?)
                """, other, UUID.randomUUID());
        UUID event = UUID.randomUUID();
        jdbc.update("INSERT INTO events(id,organization_id,title) VALUES (?,?,'Native event')", event, UUID.randomUUID());

        Flyway.configure().dataSource(source).load().migrate();

        assertThat(jdbc.queryForList("SELECT id FROM concerts", UUID.class)).containsExactly(other);
        assertThat(jdbc.queryForList("SELECT id FROM events WHERE legacy_concert_id IS NOT NULL", UUID.class))
                .containsExactly(other);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM events WHERE id=?", Integer.class, event)).isOne();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM performances WHERE legacy_concert_id IS NOT NULL",
                Integer.class)).isOne();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM ticket_types WHERE concert_id <> ?", Integer.class, other))
                .isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sale_config_outbox WHERE concert_id <> ?",
                Integer.class, other)).isZero();
    }
}
