package org.ticketbox.ticketing.performance.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpMethod.PUT;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.TimeUnit;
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
import org.ticketbox.ticketing.performance.domain.PerformanceSale;
import org.ticketbox.ticketing.performance.domain.PerformanceSale.Group;
import org.ticketbox.ticketing.performance.domain.PerformanceSale.Kind;
import org.ticketbox.ticketing.performance.domain.PerformanceSale.Offer;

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
    void concurrentBuyersOfTheLastPlacesInDifferentGroupsRecordTheSellOut() throws Exception {
        var now = OffsetDateTime.now(ZoneOffset.UTC).withNano(0);
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();
        var sale = new PerformanceSale(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), null, 1, 1L, "a".repeat(64),
                "Test show", "Venue", now.plusDays(2), now.plusDays(2).plusHours(2), null, "Asia/Ho_Chi_Minh",
                now.minusDays(1), now.plusDays(1), "ON_SALE", false, true, null, 4,
                List.of(new Group(first, UUID.randomUUID(), "Floor", 1, Kind.GA, List.of()),
                        new Group(second, UUID.randomUUID(), "Balcony", 1, Kind.GA, List.of())),
                List.of(new Offer(UUID.randomUUID(), first, "Floor", BigDecimal.valueOf(150_000), "VND",
                                now.minusDays(1), now.plusDays(1), true),
                        new Offer(UUID.randomUUID(), second, "Balcony", BigDecimal.valueOf(150_000), "VND",
                                now.minusDays(1), now.plusDays(1), true)), null, null, null);
        tx.execute(status -> catalog.apply(sale));
        jdbc.update("UPDATE performance_groups SET available=0,held=1 WHERE performance_id=?", sale.id());

        // Both checkouts are in flight together: neither can see the other's allocation while it runs.
        var bothUpdated = new CyclicBarrier(2);
        var checkouts = List.of(first, second).stream().map(group -> CompletableFuture.runAsync(() -> tx.execute(status -> {
            jdbc.update("UPDATE performance_groups SET held=0,allocated=1 WHERE performance_id=? AND id=?", sale.id(), group);
            try {
                bothUpdated.await(10, TimeUnit.SECONDS);
            } catch (Exception failure) {
                throw new IllegalStateException(failure);
            }
            return null;
        }))).toList();
        CompletableFuture.allOf(checkouts.toArray(CompletableFuture[]::new)).get(30, TimeUnit.SECONDS);

        assertThat(outbox(sale.id())).isEqualTo("true:1");
    }

    @Test
    void stockChangesOnlyMarkThePerformanceDirty() {
        var sale = JdbcPerformanceSalesTest.sale(false);
        tx.execute(status -> catalog.apply(sale));
        jdbc.queryForObject("SELECT sweep_performance_availability(500)", Integer.class);
        jdbc.update("UPDATE performance_groups SET section_label='Renamed' WHERE performance_id=?", sale.id());
        assertThat(dirty(sale.id())).as("a label change is not a stock change").isZero();

        jdbc.update("UPDATE performance_groups SET available=0,allocated=1 WHERE performance_id=?", sale.id());
        assertThat(dirty(sale.id())).isEqualTo(1);
        assertThat(jdbc.queryForList("SELECT 1 FROM performance_availability_outbox WHERE performance_id=?",
                sale.id())).as("checkout does not evaluate or write the outbox").isEmpty();
        assertThat(outbox(sale.id())).isEqualTo("true:1");
        assertThat(dirty(sale.id())).isZero();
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

    private static long dirty(UUID id) {
        return jdbc.queryForObject("SELECT count(*) FROM performance_availability_dirty WHERE performance_id=?",
                Long.class, id);
    }

    private static long delivered(UUID id) {
        return jdbc.queryForObject("SELECT delivered_version FROM performance_availability_outbox WHERE performance_id=?",
                Long.class, id);
    }

    private static String outbox(UUID id) {
        jdbc.queryForObject("SELECT sweep_performance_availability(500)", Integer.class);
        var rows = jdbc.queryForList("SELECT sold_out||':'||version AS state FROM performance_availability_outbox WHERE performance_id=?",
                String.class, id);
        return rows.isEmpty() ? null : rows.getFirst();
    }
}
