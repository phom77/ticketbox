package org.ticketbox.ticketing.integration.catalog;

import static org.assertj.core.api.Assertions.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.ticketing.infrastructure.integration.catalog.TicketingCatalogReceiver;
import org.ticketbox.ticketing.infrastructure.integration.catalog.TicketingCatalogProjection;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.time.OffsetDateTime;
import java.util.UUID;
import java.util.concurrent.Executors;

@Testcontainers
class TicketingCatalogReceiverIntegrationTest {
    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    static final ObjectMapper json = new ObjectMapper();
    static JdbcTemplate ticketing;
    static TransactionTemplate ticketingTransaction;

    @BeforeAll
    static void migrate() {
        ticketing = database("ticketing");
        ticketingTransaction =
                new TransactionTemplate(
                        new DataSourceTransactionManager(ticketing.getDataSource()));
    }

    static JdbcTemplate database(String service) {
        var admin =
                new JdbcTemplate(
                        new DriverManagerDataSource(
                                postgres.getJdbcUrl(),
                                postgres.getUsername(),
                                postgres.getPassword()));
        admin.execute("CREATE DATABASE " + service);
        String url = postgres.getJdbcUrl().replace("/test", "/" + service);
        Flyway.configure()
                .dataSource(url, postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration")
                .load()
                .migrate();
        var dataSource = new DriverManagerDataSource(url, postgres.getUsername(), postgres.getPassword());
        // The fixtures are legacy demo concerts, which V29 removes from real databases.
        org.ticketbox.ticketing.support.LegacyDemoSeed.load(dataSource);
        return new JdbcTemplate(dataSource);
    }

    ObjectNode catalog(UUID id, long version, String title) {
        String payload =
                ticketing.queryForObject(
                        """
SELECT jsonb_build_object('id',c.id,'version',1,'deleted',false,'concert',to_jsonb(c),
'types',(SELECT jsonb_agg(to_jsonb(t)) FROM ticket_types t WHERE t.concert_id=c.id))::text
FROM concerts c WHERE id=?
""",
                        String.class,
                        id);
        try {
            var result = (ObjectNode) json.readTree(payload);
            result.put("version", version);
            ((ObjectNode) result.get("concert")).put("title", title);
            return result;
        } catch (Exception failure) {
            throw new IllegalStateException(failure);
        }
    }

    @Test
    void lateAndConcurrentConfigurationsCannotRegressAppliedVersion() throws Exception {
        UUID id =
                ticketing.queryForObject("SELECT id FROM concerts ORDER BY id LIMIT 1", UUID.class);
        var receiver = new TicketingCatalogReceiver(ticketing);
        var newer = catalog(id, 12, "Version twelve");
        var older = catalog(id, 11, "Version eleven");
        try (var workers = Executors.newFixedThreadPool(2)) {
            var first =
                    workers.submit(
                            () ->
                                    ticketingTransaction.executeWithoutResult(
                                            tx -> receiver.catalog(newer)));
            var second =
                    workers.submit(
                            () ->
                                    ticketingTransaction.executeWithoutResult(
                                            tx -> receiver.catalog(older)));
            first.get();
            second.get();
        }
        assertThat(
                        ticketing.queryForObject(
                                "SELECT title FROM concerts WHERE id=?", String.class, id))
                .isEqualTo("Version twelve");
        assertThat(
                        ticketing.queryForObject(
                                "SELECT version FROM projection_versions WHERE kind='catalog' AND"
                                        + " id=?",
                                Long.class,
                                id))
                .isEqualTo(12);
    }

    @Test
    void legacyCatalogCannotOverwriteAnActivatedPerformance() {
        UUID id = ticketing.queryForObject("SELECT id FROM concerts ORDER BY id LIMIT 1", UUID.class);
        String currentTitle = ticketing.queryForObject("SELECT title FROM concerts WHERE id=?", String.class, id);
        var envelope = catalog(id, 199, "Stale legacy publisher");
        ticketing.update("UPDATE concerts SET sales_mode='V2' WHERE id=?", id);
        try {
            var receiver = new TicketingCatalogReceiver(ticketing);
            assertThatThrownBy(() -> ticketingTransaction.executeWithoutResult(tx -> receiver.catalog(envelope)))
                    .isInstanceOf(IllegalStateException.class)
                    .hasMessageContaining("performance");
            assertThat(ticketing.queryForObject("SELECT title FROM concerts WHERE id=?", String.class, id))
                    .isEqualTo(currentTitle);
        } finally {
            ticketing.update("UPDATE concerts SET sales_mode='V1' WHERE id=?", id);
        }
    }

    @Test
    void failedInventoryResizeRollsBackMetadataAndVersionTogether() {
        UUID type =
                ticketing.queryForObject(
                        "SELECT ticket_type_id FROM ticket_inventory ORDER BY ticket_type_id DESC"
                                + " LIMIT 1",
                        UUID.class);
        UUID id =
                ticketing.queryForObject(
                        "SELECT concert_id FROM ticket_types WHERE id=?", UUID.class, type);
        String previous =
                ticketing.queryForObject("SELECT title FROM concerts WHERE id=?", String.class, id);
        ticketing.update(
                "UPDATE ticket_inventory SET available_qty=total_quantity-1 WHERE ticket_type_id=?",
                type);
        var envelope = catalog(id, 100, "Must roll back");
        for (var node : envelope.withArray("types")) {
            if (node.get("id").asText().equals(type.toString())) {
                ((ObjectNode) node).put("total_quantity", node.get("total_quantity").asInt() + 1);
            }
        }
        var receiver = new TicketingCatalogReceiver(ticketing);
        assertThatThrownBy(
                        () ->
                                ticketingTransaction.executeWithoutResult(
                                        tx -> receiver.catalog(envelope)))
                .isInstanceOf(IllegalStateException.class);
        assertThat(
                        ticketing.queryForObject(
                                "SELECT title FROM concerts WHERE id=?", String.class, id))
                .isEqualTo(previous);
        assertThat(
                        ticketing.queryForObject(
                                "SELECT count(*) FROM projection_versions WHERE kind='catalog' AND"
                                        + " id=?",
                                Long.class,
                                id))
                .isZero();
    }

    @Test
    void governedSaleStaysClosedToDirectEntryBeforeItsReleaseTime() {
        UUID id = ticketing.queryForObject("SELECT id FROM concerts ORDER BY id OFFSET 1 LIMIT 1", UUID.class);
        var snapshot = catalog(id, 50, "Scheduled fixture");
        var concert = (ObjectNode) snapshot.get("concert");
        concert.put("status", "ON_SALE");
        concert.put("public_release_at", OffsetDateTime.now().plusHours(1).toString());
        var receiver = new TicketingCatalogReceiver(ticketing);
        ticketingTransaction.executeWithoutResult(tx -> receiver.catalog(snapshot));

        var projection = new TicketingCatalogProjection(ticketing, new NamedParameterJdbcTemplate(ticketing), null);
        assertThat(projection.findConcertById(id).orElseThrow().status()).isEqualTo("DRAFT");
        assertThat(projection.lockAndCheckSalesSuspended(id)).isTrue();
    }
}
