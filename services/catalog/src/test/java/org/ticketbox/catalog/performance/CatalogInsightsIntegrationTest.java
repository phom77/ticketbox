package org.ticketbox.catalog.performance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.performance.application.CatalogInsights;
import org.ticketbox.catalog.performance.application.CatalogInsightsStore.Bucket;
import org.ticketbox.catalog.performance.infrastructure.JdbcCatalogInsightsStore;
import org.ticketbox.catalog.performance.web.CatalogInsightsController;
import org.ticketbox.catalog.web.GlobalExceptionHandler;

@Testcontainers
class CatalogInsightsIntegrationTest {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    // Monday 2030-05-06 .. Sunday 2030-05-19
    private static final LocalDate FROM = LocalDate.parse("2030-05-08");
    private static final LocalDate TO = LocalDate.parse("2030-05-14");

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    private static JdbcTemplate jdbc;
    private final UUID actor = UUID.randomUUID();
    private final UUID space = UUID.randomUUID();
    private CatalogInsights insights;
    private MockMvc mvc;

    @BeforeAll
    static void migrate() {
        var source = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure().dataSource(source).load().migrate();
        jdbc = new JdbcTemplate(source);
    }

    @BeforeEach
    void setup() {
        for (String table : new String[] {"performance_publication_reviews", "performance_sale_publications",
                "performances", "events", "venue_spaces", "venues"}) {
            jdbc.update("DELETE FROM " + table);
        }
        var json = new ObjectMapper().findAndRegisterModules().disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        insights = new CatalogInsights(new JdbcCatalogInsightsStore(jdbc));
        mvc = MockMvcBuilders.standaloneSetup(new CatalogInsightsController(insights))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setMessageConverters(new MappingJackson2HttpMessageConverter(json)).build();
        UUID venue = UUID.randomUUID();
        jdbc.update("INSERT INTO venues(id,organization_id,name,address) VALUES (?,?,'Theater','District One')",
                venue, UUID.randomUUID());
        jdbc.update("INSERT INTO venue_spaces(id,venue_id,name) VALUES (?,?,'Stage')", space, venue);
    }

    @Test
    void countsEventsAndPerformancesByLifecycleAndTotals() throws Exception {
        UUID orgA = UUID.randomUUID();
        UUID orgB = UUID.randomUUID();
        OffsetDateTime now = OffsetDateTime.now();
        UUID empty = event(orgA, day(FROM));
        UUID live = event(orgA, day(FROM));
        show(live, now.plusDays(3), "ON_SALE", true, now.minusDays(1));
        show(live, now.plusDays(20), "ON_SALE", true, now.minusDays(1));
        UUID past = event(orgB, day(FROM));
        show(past, now.minusDays(5), "COMPLETED", true, now.minusDays(9));
        UUID draft = event(orgB, day(FROM));
        show(draft, now.plusDays(2), "DRAFT", false, null);
        UUID cancelled = event(UUID.randomUUID(), day(FROM));
        show(cancelled, now.plusDays(2), "CANCELLED", true, now.minusDays(2));
        UUID soldOut = event(orgA, day(FROM));
        show(soldOut, now.plusDays(40), "SOLD_OUT", true, now.minusDays(2));

        var report = insights.report(FROM, TO, Bucket.DAY);

        assertThat(report.eventsByLifecycle()).containsEntry(org.ticketbox.catalog.performance.application
                .CatalogInsightsStore.Lifecycle.DRAFT, 2L); // no performance + draft performance
        var states = report.eventsByLifecycle();
        assertThat(states.values().stream().mapToLong(Long::longValue).sum()).isEqualTo(6);
        assertThat(states.get(org.ticketbox.catalog.performance.application.CatalogInsightsStore.Lifecycle.ON_SALE)).isEqualTo(1);
        assertThat(states.get(org.ticketbox.catalog.performance.application.CatalogInsightsStore.Lifecycle.SOLD_OUT)).isEqualTo(1);
        assertThat(states.get(org.ticketbox.catalog.performance.application.CatalogInsightsStore.Lifecycle.PAST)).isEqualTo(1);
        assertThat(states.get(org.ticketbox.catalog.performance.application.CatalogInsightsStore.Lifecycle.CANCELLED)).isEqualTo(1);
        assertThat(report.performancesByStatus().values().stream().mapToLong(Long::longValue).sum()).isEqualTo(6);
        assertThat(report.totals().events()).isEqualTo(6);
        assertThat(report.totals().performances()).isEqualTo(6);
        // orgA (on sale, sold out) and orgB (completed) and the cancelled event's organization: published once
        assertThat(report.totals().organizationsWithPublishedEvent()).isEqualTo(3);
        assertThat(report.totals().upcomingPerformances().next7Days()).isEqualTo(1);
        assertThat(report.totals().upcomingPerformances().next30Days()).isEqualTo(2);
        assertThat(empty).isNotNull();
    }

    @Test
    void seriesAreZeroFilledAndBucketedInTheReportingZone() throws Exception {
        UUID org = UUID.randomUUID();
        // 2030-05-09 00:30 local is still 2030-05-08 in UTC: it must land in the 9th.
        UUID first = event(org, FROM.plusDays(1).atTime(0, 30).atZone(ZONE).toOffsetDateTime());
        event(org, FROM.minusDays(1).atTime(23, 0).atZone(ZONE).toOffsetDateTime()); // before the period
        show(first, FROM.plusDays(3).atTime(20, 0).atZone(ZONE).toOffsetDateTime(), "ON_SALE", true,
                FROM.plusDays(2).atTime(10, 0).atZone(ZONE).toOffsetDateTime());
        // a second performance published later does not publish the event again
        show(first, FROM.plusDays(4).atTime(20, 0).atZone(ZONE).toOffsetDateTime(), "ON_SALE", true,
                FROM.plusDays(5).atTime(10, 0).atZone(ZONE).toOffsetDateTime());
        // drafts and cancellations do not start
        show(first, FROM.plusDays(3).atTime(21, 0).atZone(ZONE).toOffsetDateTime(), "DRAFT", false, null);

        var daily = insights.report(FROM, TO, Bucket.DAY).series();
        assertThat(daily).hasSize(7);
        assertThat(daily.get(1).bucketStart()).isEqualTo(FROM.plusDays(1));
        assertThat(daily.get(1).eventsCreated()).isEqualTo(1);
        assertThat(daily.get(0).eventsCreated()).isZero();
        assertThat(daily.stream().mapToLong(p -> p.eventsPublished()).sum()).isEqualTo(1);
        assertThat(daily.get(2).eventsPublished()).isEqualTo(1);
        assertThat(daily.get(3).performancesStarting()).isEqualTo(1);
        assertThat(daily.get(4).performancesStarting()).isEqualTo(1);
        assertThat(daily.stream().mapToLong(p -> p.performancesStarting()).sum()).isEqualTo(2);

        var weekly = insights.report(FROM, TO, Bucket.WEEK).series();
        assertThat(weekly).hasSize(2);
        assertThat(weekly.get(0).bucketStart()).isEqualTo(LocalDate.parse("2030-05-06"));
        assertThat(weekly.get(0).eventsCreated() + weekly.get(1).eventsCreated()).isEqualTo(1);
        assertThat(weekly.get(0).performancesStarting() + weekly.get(1).performancesStarting()).isEqualTo(2);
    }

    @Test
    void validatesThePeriodAndGroupBy() throws Exception {
        assertThatThrownBy(() -> insights.report(TO, FROM, Bucket.DAY)).isInstanceOf(AppException.class);
        assertThatThrownBy(() -> insights.report(FROM, FROM.plusDays(366), Bucket.DAY)).isInstanceOf(AppException.class);
        mvc.perform(get("/api/admin/insights/catalog").param("from", "2030-05-08").param("to", "2030-05-14")
                        .param("groupBy", "week"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.groupBy").value("WEEK"))
                .andExpect(jsonPath("$.data.timezone").value("Asia/Ho_Chi_Minh"))
                .andExpect(jsonPath("$.data.eventsByLifecycle.DRAFT").value(0))
                .andExpect(jsonPath("$.data.series.length()").value(2));
        mvc.perform(get("/api/admin/insights/catalog").param("groupBy", "month")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/insights/catalog").param("from", "yesterday")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/admin/insights/catalog").param("from", "2030-05-14").param("to", "2030-05-08"))
                .andExpect(status().isBadRequest());
    }

    private OffsetDateTime day(LocalDate date) {
        return date.atStartOfDay(ZONE).toOffsetDateTime();
    }

    private UUID event(UUID organization, OffsetDateTime created) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO events(id,organization_id,title,created_at) VALUES (?,?,'Fixture',?)",
                id, organization, created);
        return id;
    }

    private void show(UUID event, OffsetDateTime start, String state, boolean published, OffsetDateTime publishedAt) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO performances(id,event_id,venue_space_id,starts_at,ends_at,timezone,
                                         sale_start_at,sale_end_at,status,sale_version)
                VALUES (?,?,?,?,?,'Asia/Ho_Chi_Minh',?,?,?,?)
                """, id, event, space, start, start.plusHours(2), start.minusDays(10), start.minusHours(1), state,
                published ? 1 : 0);
        if (published) {
            jdbc.update("""
                    INSERT INTO performance_sale_publications(performance_id,version,payload,actor_id,published_at,ticketing_ack)
                    VALUES (?,1,'{}',?,?,true)
                    """, id, actor, publishedAt);
        }
    }
}
