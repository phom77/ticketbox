package org.ticketbox.catalog.performance.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.catalog.performance.application.PerformanceAvailability;

/** Ticketing's sold-out signal moves native performances between ON_SALE and SOLD_OUT only. */
@Testcontainers
class PerformanceAvailabilityIntegrationTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    static JdbcTemplate jdbc;
    static PerformanceAvailability availability;
    static UUID space;

    @BeforeAll
    static void migrate() {
        var source = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure().dataSource(source).load().migrate();
        jdbc = new JdbcTemplate(source);
        availability = new PerformanceAvailability(new JdbcPerformanceAvailabilityStore(jdbc));
        UUID venue = UUID.randomUUID();
        space = UUID.randomUUID();
        jdbc.update("INSERT INTO venues(id,organization_id,name,address) VALUES (?,?,'Theater','District One')",
                venue, UUID.randomUUID());
        jdbc.update("INSERT INTO venue_spaces(id,venue_id,name) VALUES (?,?,'Stage')", space, venue);
    }

    @Test
    void appliesSoldOutAndAvailableAgain() {
        UUID id = performance("ON_SALE");
        assertThat(availability.apply(id, 1, true)).isEqualTo(1);
        assertThat(status(id)).isEqualTo("SOLD_OUT");
        assertThat(availability.apply(id, 2, false)).isEqualTo(2);
        assertThat(status(id)).isEqualTo("ON_SALE");
    }

    @Test
    void isIdempotentAndIgnoresStaleVersions() {
        UUID id = performance("ON_SALE");
        availability.apply(id, 2, true);
        availability.apply(id, 2, true);
        assertThat(status(id)).isEqualTo("SOLD_OUT");
        // A late older "available" signal is acknowledged but does not undo the newer state.
        assertThat(availability.apply(id, 1, false)).isEqualTo(1);
        assertThat(status(id)).isEqualTo("SOLD_OUT");
        assertThat(jdbc.queryForObject("SELECT version FROM performance_availability_inbox WHERE performance_id=?",
                Long.class, id)).isEqualTo(2);
    }

    @Test
    void neverOverridesStatusesOutsideTheOnSaleSoldOutPair() {
        for (String state : new String[] {"CANCELLED", "COMPLETED", "DRAFT"}) {
            UUID id = performance(state);
            availability.apply(id, 1, true);
            assertThat(status(id)).as(state).isEqualTo(state);
        }
        UUID cancelled = performance("SOLD_OUT");
        jdbc.update("UPDATE performances SET status='CANCELLED' WHERE id=?", cancelled);
        availability.apply(cancelled, 1, false);
        assertThat(status(cancelled)).isEqualTo("CANCELLED");
    }

    @Test
    void contractListsExactlyTheSignalFields() throws Exception {
        var directory = Path.of("").toAbsolutePath();
        while (directory != null && !Files.exists(directory.resolve("contracts/ticketing.performance-availability.v1.json"))) {
            directory = directory.getParent();
        }
        assertThat(directory).isNotNull();
        var schema = new ObjectMapper().readTree(
                directory.resolve("contracts/ticketing.performance-availability.v1.json").toFile());
        var fields = new HashSet<String>();
        schema.path("properties").fieldNames().forEachRemaining(fields::add);
        assertThat(fields).containsExactlyInAnyOrder("performanceId", "version", "soldOut");
        assertThat(schema.path("additionalProperties").asBoolean(true)).isFalse();
    }

    private static String status(UUID id) {
        return jdbc.queryForObject("SELECT status FROM performances WHERE id=?", String.class, id);
    }

    private static UUID performance(String state) {
        UUID event = UUID.randomUUID();
        UUID id = UUID.randomUUID();
        var start = OffsetDateTime.parse("2030-05-10T20:00:00+07:00");
        jdbc.update("INSERT INTO events(id,organization_id,title) VALUES (?,?,'Show')", event, UUID.randomUUID());
        jdbc.update("""
                INSERT INTO performances(id,event_id,venue_space_id,starts_at,ends_at,timezone,
                                         sale_start_at,sale_end_at,status)
                VALUES (?,?,?,?,?,'Asia/Ho_Chi_Minh',?,?,?)
                """, id, event, space, start, start.plusHours(2), start.minusDays(30), start.minusHours(1), state);
        return id;
    }
}
