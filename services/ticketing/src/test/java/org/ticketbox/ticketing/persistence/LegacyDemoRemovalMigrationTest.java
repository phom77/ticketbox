package org.ticketbox.ticketing.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/** V28 removes the legacy demo concerts even when local use added orders, disruptions and performance stock. */
@Testcontainers
class LegacyDemoRemovalMigrationTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    static final UUID SEED = UUID.fromString("10000000-0000-0000-0000-000000000002");

    @Test
    void removesSeedConcertsWithLocallyAddedDependentsAndKeepsOtherConcerts() {
        var source = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure().dataSource(source).target("27").load().migrate();
        var jdbc = new JdbcTemplate(source);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM concerts", Integer.class)).isEqualTo(21);

        UUID other = UUID.randomUUID();
        copy(jdbc, "concerts", SEED, "{\"id\":\"" + other + "\"}");
        UUID otherType = UUID.randomUUID();
        UUID seedType = jdbc.queryForObject("SELECT id FROM ticket_types WHERE concert_id=? ORDER BY id LIMIT 1", UUID.class, SEED);
        copy(jdbc, "ticket_types", seedType, "{\"id\":\"" + otherType + "\",\"concert_id\":\"" + other + "\"}");

        // A cancellation with buyer notices on a seed concert.
        UUID disruption = UUID.randomUUID();
        jdbc.update("INSERT INTO event_disruptions(id,concert_id,kind,reason,actor_id) VALUES (?,?,'CANCEL','Local test',?)",
                disruption, SEED, UUID.randomUUID());
        jdbc.update("INSERT INTO event_disruption_notices(operation_id,user_id) VALUES (?,?)", disruption, UUID.randomUUID());

        // Performance stock for a seed id, with a seat allocated to an order line.
        jdbc.update("""
                INSERT INTO performance_sales(id,event_id,source_version,ends_at,timezone,max_per_account,source_payload)
                VALUES (?,?,1,now(),'Asia/Ho_Chi_Minh',4,'{}')
                """, SEED, UUID.randomUUID());
        UUID group = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO performance_groups(performance_id,id,section_id,section_label,kind,capacity,available,held,allocated)
                VALUES (?,?,?,'Balcony','ASSIGNED',1,0,0,0)
                """, SEED, group, UUID.randomUUID());
        UUID offer = UUID.randomUUID();
        copy(jdbc, "ticket_types", seedType, "{\"id\":\"" + offer + "\",\"name\":\"Reserved\",\"performance_offer\":true}");
        jdbc.update("INSERT INTO performance_offers(id,performance_id,group_id,sale_start_at,sale_end_at) VALUES (?,?,?,now(),now()+interval '1 day')",
                offer, SEED, group);
        UUID order = UUID.randomUUID();
        UUID line = UUID.randomUUID();
        UUID seat = UUID.randomUUID();
        jdbc.update("INSERT INTO orders(id,user_id,concert_id,total_amount,idempotency_key) VALUES (?,?,?,1,?)",
                order, UUID.randomUUID(), SEED, order.toString());
        jdbc.update("""
                INSERT INTO order_items(id,order_id,ticket_type_id,quantity,unit_price,subtotal,
                                        group_id,seat_id,offer_name,section_label,row_label,seat_label)
                VALUES (?,?,?,1,1,1,?,?,'Reserved','Balcony','A','1')
                """, line, order, offer, group, seat);
        jdbc.update("""
                INSERT INTO performance_seats(performance_id,id,group_id,row_label,seat_label,status,order_item_id)
                VALUES (?,?,?,'A','1','ALLOCATED',?)
                """, SEED, seat, group, line);

        Flyway.configure().dataSource(source).load().migrate();

        assertThat(jdbc.queryForList("SELECT id FROM concerts", UUID.class)).containsExactly(other);
        assertThat(jdbc.queryForList("SELECT id FROM ticket_types", UUID.class)).containsExactly(otherType);
        for (String table : new String[] {"orders", "order_items", "tickets", "event_disruptions", "event_disruption_notices",
                "performance_sales", "performance_groups", "performance_seats", "performance_offers"}) {
            assertThat(jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class)).as(table).isZero();
        }
    }

    /** Inserts a copy of a row with some columns replaced, so the fixture follows the current schema. */
    private static void copy(JdbcTemplate jdbc, String table, UUID id, String changes) {
        jdbc.update("INSERT INTO " + table + " SELECT (jsonb_populate_record(NULL::" + table
                + ", to_jsonb(t) || CAST(? AS jsonb))).* FROM " + table + " t WHERE t.id = ?", changes, id);
    }
}
