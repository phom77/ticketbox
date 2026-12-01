package org.ticketbox.checkin.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** V15 removes the legacy demo concerts even when local use added refund holds, and keeps other concerts. */
@Testcontainers
class LegacyDemoRemovalMigrationTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Test
    void removesSeedConcertsWithRefundHoldsAndKeepsOtherConcerts() {
        var source = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure().dataSource(source).target("14").load().migrate();
        var jdbc = new JdbcTemplate(source);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM concerts", Integer.class)).isEqualTo(21);
        UUID ticket = jdbc.queryForObject("SELECT id FROM tickets ORDER BY id LIMIT 1", UUID.class);
        UUID seed = jdbc.queryForObject("SELECT concert_id FROM tickets WHERE id=?", UUID.class, ticket);

        UUID other = UUID.randomUUID();
        jdbc.update("INSERT INTO concerts SELECT (jsonb_populate_record(NULL::concerts, to_jsonb(c) || CAST(? AS jsonb))).*"
                + " FROM concerts c WHERE c.id = ?", "{\"id\":\"" + other + "\"}", seed);
        // A refund hold on a seed ticket: the ticket points at its case.
        UUID refundCase = UUID.randomUUID();
        jdbc.update("INSERT INTO checkin_refund_cases(id,ticket_ids,state) VALUES (?,ARRAY[?]::uuid[],'HELD')", refundCase, ticket);
        jdbc.update("UPDATE tickets SET refund_case_id=? WHERE id=?", refundCase, ticket);

        Flyway.configure().dataSource(source).load().migrate();

        assertThat(jdbc.queryForList("SELECT id FROM concerts", UUID.class)).containsExactly(other);
        for (String table : new String[] {"tickets", "ticket_types", "checkin_logs", "admission_outbox",
                "checkin_refund_cases", "guest_lists"}) {
            assertThat(jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class)).as(table).isZero();
        }
    }
}
