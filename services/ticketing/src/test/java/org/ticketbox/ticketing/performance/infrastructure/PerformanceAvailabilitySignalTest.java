package org.ticketbox.ticketing.performance.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpMethod.PUT;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClient;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** Selling the last place emits a sold-out signal; a returned place emits an available one. */
@Testcontainers
class PerformanceAvailabilitySignalTest {
    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    static JdbcTemplate jdbc;
    static TransactionTemplate tx;
    static JdbcPerformanceCatalog catalog;

    @BeforeAll
    static void migrate() {
        var dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        Flyway.configure().dataSource(dataSource).load().migrate();
        jdbc = new JdbcTemplate(dataSource);
        tx = new TransactionTemplate(new DataSourceTransactionManager(dataSource));
        catalog = new JdbcPerformanceCatalog(jdbc, new ObjectMapper().findAndRegisterModules());
    }

    @Test
    void generalAdmissionSoldOutRefundAndHoldsThatAreNotSoldOut() {
        var sale = JdbcPerformanceSalesTest.sale(false);
        tx.execute(status -> catalog.apply(sale));
        UUID group = sale.groups().getFirst().id();
        assertThat(outbox(sale.id())).isNull();

        jdbc.update("UPDATE performance_groups SET available=0,held=1 WHERE performance_id=? AND id=?", sale.id(), group);
        assertThat(outbox(sale.id())).as("a hold is not sold out").isNull();

        jdbc.update("UPDATE performance_groups SET held=0,allocated=1 WHERE performance_id=? AND id=?", sale.id(), group);
        assertThat(outbox(sale.id())).isEqualTo("true:1");

        jdbc.update("UPDATE performance_groups SET allocated=0,available=1 WHERE performance_id=? AND id=?", sale.id(), group);
        assertThat(outbox(sale.id())).isEqualTo("false:2");

        // No change of state, no new version.
        jdbc.update("UPDATE performance_groups SET available=1 WHERE performance_id=? AND id=?", sale.id(), group);
        assertThat(outbox(sale.id())).isEqualTo("false:2");
    }

    @Test
    void assignedSeatsSoldOutThenReleased() {
        var sale = JdbcPerformanceSalesTest.sale(true);
        tx.execute(status -> catalog.apply(sale));
        UUID seat = jdbc.queryForObject("SELECT id FROM performance_seats WHERE performance_id=?", UUID.class, sale.id());
        UUID type = sale.offers().getFirst().id();
        tx.execute(status -> {
            // The fixture has no order: skip foreign keys only while inserting the order line.
            UUID item = UUID.randomUUID();
            jdbc.execute("SET LOCAL session_replication_role = replica");
            jdbc.update("INSERT INTO order_items(id,order_id,ticket_type_id,quantity,unit_price,subtotal) VALUES (?,?,?,1,150000,150000)", item,
                    UUID.randomUUID(), type);
            jdbc.execute("SET LOCAL session_replication_role = DEFAULT");
            return jdbc.update("UPDATE performance_seats SET status='ALLOCATED',order_item_id=? WHERE performance_id=? AND id=?",
                    item, sale.id(), seat);
        });
        assertThat(outbox(sale.id())).isEqualTo("true:1");
        jdbc.update("UPDATE performance_seats SET status='AVAILABLE',order_item_id=NULL WHERE performance_id=? AND id=?",
                sale.id(), seat);
        assertThat(outbox(sale.id())).isEqualTo("false:2");
    }

    @Test
    void publisherDeliversVersionedSignalsAndRetriesUntilAcknowledged() {
        var sale = JdbcPerformanceSalesTest.sale(false);
        tx.execute(status -> catalog.apply(sale));
        UUID group = sale.groups().getFirst().id();
        jdbc.update("UPDATE performance_groups SET available=0,allocated=1 WHERE performance_id=? AND id=?", sale.id(), group);
        var http = RestClient.builder();
        var catalogServer = MockRestServiceServer.bindTo(http).build();
        var publisher = new PerformanceAvailabilityPublisher(jdbc, http.build(), "http://catalog");
        String uri = "http://catalog/internal/split/v1/performances/" + sale.id() + "/availability";

        catalogServer.expect(requestTo(uri)).andExpect(method(PUT)).andExpect(jsonPath("$.soldOut").value(true))
                .andExpect(jsonPath("$.version").value(1)).andRespond(withServerError());
        catalogServer.expect(requestTo(uri)).andRespond(withSuccess("{\"version\":1}", MediaType.APPLICATION_JSON));
        publisher.publish();
        assertThat(delivered(sale.id())).isZero();

        publisher.publish();
        assertThat(delivered(sale.id())).isEqualTo(1);
        publisher.publish();
        catalogServer.verify();
    }

    private static long delivered(UUID id) {
        return jdbc.queryForObject("SELECT delivered_version FROM performance_availability_outbox WHERE performance_id=?",
                Long.class, id);
    }

    private static String outbox(UUID id) {
        var rows = jdbc.queryForList("SELECT sold_out||':'||version AS state FROM performance_availability_outbox WHERE performance_id=?",
                String.class, id);
        return rows.isEmpty() ? null : rows.getFirst();
    }
}
