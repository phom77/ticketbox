package org.ticketbox.ticketing.performance.infrastructure;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/**
 * Delivers the sold-out state of native performances to Catalog (contract
 * ticketing.performance-availability.v1). The outbox keeps one row per performance with a version
 * that grows with each change; Catalog acknowledges the version it handled. Each run first sweeps the
 * performances whose stock changed since the last run (see V29).
 */
@Component
public class PerformanceAvailabilityPublisher {
    private static final Logger LOG = LoggerFactory.getLogger(PerformanceAvailabilityPublisher.class);
    private final JdbcTemplate jdbc;
    private final RestClient http;
    private final String catalog;

    public PerformanceAvailabilityPublisher(JdbcTemplate jdbc, RestClient http,
                                            @Value("${split.catalog-url}") String catalog) {
        this.jdbc = jdbc;
        this.http = http;
        this.catalog = catalog;
    }

    @Scheduled(fixedDelayString = "${split.availability-interval-ms:2000}")
    public void publish() {
        try {
            // Recompute dirty performances from committed stock; checkout transactions never do this work.
            jdbc.queryForObject("SELECT sweep_performance_availability(500)", Integer.class);
        } catch (RuntimeException failure) {
            LOG.warn("Availability sweep will retry: {}", failure.getMessage());
        }
        var pending = jdbc.query("""
                SELECT performance_id,version,sold_out FROM performance_availability_outbox
                WHERE delivered_version<version ORDER BY performance_id LIMIT 100
                """, (rs, row) -> new Pending(rs.getObject("performance_id", UUID.class), rs.getLong("version"),
                rs.getBoolean("sold_out")));
        for (var item : pending) {
            try {
                var response = http.put()
                        .uri(catalog + "/internal/split/v1/performances/{id}/availability", item.id())
                        .header(HttpHeaders.CONNECTION, "close")
                        .body(new Message(item.id(), item.version(), item.soldOut()))
                        .retrieve().body(JsonNode.class);
                if (response == null || !response.path("version").canConvertToLong()
                        || response.path("version").longValue() != item.version()) {
                    LOG.warn("Availability {} version {} did not receive a matching acknowledgment",
                            item.id(), item.version());
                    continue;
                }
                jdbc.update("""
                        UPDATE performance_availability_outbox SET delivered_version=GREATEST(delivered_version,?)
                        WHERE performance_id=?
                        """, item.version(), item.id());
            } catch (RuntimeException failure) {
                LOG.warn("Availability {} version {} will retry: {}", item.id(), item.version(),
                        failure.getMessage());
            }
        }
    }

    private record Pending(UUID id, long version, boolean soldOut) {}

    record Message(UUID performanceId, long version, boolean soldOut) {}
}
