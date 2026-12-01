package org.ticketbox.catalog.performance.infrastructure;

import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.ticketbox.catalog.performance.application.PerformanceAvailabilityStore;

@Repository
class JdbcPerformanceAvailabilityStore implements PerformanceAvailabilityStore {
    private final JdbcTemplate jdbc;

    JdbcPerformanceAvailabilityStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean record(UUID performanceId, long version, boolean soldOut) {
        return jdbc.update("""
                INSERT INTO performance_availability_inbox(performance_id,version,sold_out) VALUES (?,?,?)
                ON CONFLICT (performance_id) DO UPDATE SET version=EXCLUDED.version,sold_out=EXCLUDED.sold_out,
                    received_at=now()
                WHERE performance_availability_inbox.version<EXCLUDED.version
                """, performanceId, version, soldOut) > 0;
    }

    @Override
    public void applySoldOut(UUID performanceId, boolean soldOut) {
        jdbc.update("""
                UPDATE performances SET status=? WHERE id=? AND legacy_concert_id IS NULL AND status=?
                """, soldOut ? "SOLD_OUT" : "ON_SALE", performanceId, soldOut ? "ON_SALE" : "SOLD_OUT");
    }
}
