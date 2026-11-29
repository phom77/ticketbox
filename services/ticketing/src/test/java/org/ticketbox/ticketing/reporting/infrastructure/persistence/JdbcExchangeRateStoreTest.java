package org.ticketbox.ticketing.reporting.infrastructure.persistence;

import static org.assertj.core.api.Assertions.assertThat;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** The USD display rate keeps history and applies the newest rate whose effective date has arrived. */
@Testcontainers
class JdbcExchangeRateStoreTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Test
    void currentIsTheNewestRateEffectiveTodayAndHistoryIsKept() {
        var source = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure().dataSource(source).load().migrate();
        var store = new JdbcExchangeRateStore(new JdbcTemplate(source));
        var today = LocalDate.parse("2026-12-10");

        assertThat(store.current(today)).isNull();
        store.insert(new BigDecimal("25000.00"), LocalDate.parse("2026-12-01"), UUID.randomUUID());
        store.insert(new BigDecimal("25400.50"), LocalDate.parse("2026-12-05"), UUID.randomUUID());
        store.insert(new BigDecimal("26000.00"), LocalDate.parse("2026-12-20"), UUID.randomUUID());

        var current = store.current(today);
        assertThat(current.vndPerUsd()).isEqualByComparingTo("25400.50");
        assertThat(current.effectiveFrom()).isEqualTo("2026-12-05");
        assertThat(store.current(LocalDate.parse("2026-12-03")).vndPerUsd()).isEqualByComparingTo("25000");
        assertThat(store.history(10)).hasSize(3);
        assertThat(store.history(10).get(0).effectiveFrom()).isEqualTo("2026-12-20");
    }
}
