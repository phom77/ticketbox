package org.ticketbox.ticketing.reporting.infrastructure.persistence;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import org.ticketbox.ticketing.reporting.application.port.ExchangeRateStore;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Repository
class JdbcExchangeRateStore implements ExchangeRateStore {
    private static final RowMapper<Rate> ROW = (rs, row) -> new Rate(rs.getObject("id", UUID.class),
            rs.getBigDecimal("vnd_per_usd"), rs.getObject("effective_from", LocalDate.class),
            rs.getObject("created_at", OffsetDateTime.class));

    private final JdbcTemplate jdbc;

    JdbcExchangeRateStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Rate current(LocalDate today) {
        return jdbc.query("""
                SELECT id, vnd_per_usd, effective_from, created_at FROM usd_exchange_rates
                WHERE effective_from <= ? ORDER BY effective_from DESC, created_at DESC LIMIT 1
                """, ROW, today).stream().findFirst().orElse(null);
    }

    @Override
    public List<Rate> history(int limit) {
        return jdbc.query("""
                SELECT id, vnd_per_usd, effective_from, created_at FROM usd_exchange_rates
                ORDER BY effective_from DESC, created_at DESC LIMIT ?
                """, ROW, limit);
    }

    @Override
    public Rate insert(BigDecimal vndPerUsd, LocalDate effectiveFrom, UUID actor) {
        return jdbc.queryForObject("""
                INSERT INTO usd_exchange_rates (id, vnd_per_usd, effective_from, created_by)
                VALUES (?, ?, ?, ?) RETURNING id, vnd_per_usd, effective_from, created_at
                """, ROW, UUID.randomUUID(), vndPerUsd, effectiveFrom, actor);
    }
}
