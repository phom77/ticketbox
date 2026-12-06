package org.ticketbox.catalog.performance;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.web.client.ExpectedCount;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.catalog.performance.application.PerformanceCatalog;
import org.ticketbox.catalog.performance.application.PerformancePublicationReview;
import org.ticketbox.catalog.performance.application.WorkspaceOperations;
import org.ticketbox.catalog.performance.infrastructure.JdbcPerformanceReviewStore;
import org.ticketbox.catalog.performance.infrastructure.JdbcPerformanceStore;
import org.ticketbox.catalog.performance.infrastructure.JdbcWorkspaceOperationsStore;
import org.ticketbox.catalog.performance.web.PerformancePublicationReviewController;
import org.ticketbox.catalog.performance.web.WorkspaceOperationsController;
import org.ticketbox.catalog.web.GlobalExceptionHandler;
import org.ticketbox.catalog.web.security.OrganizationAccess;

@Testcontainers
class WorkspaceOperationsIntegrationTest {
    private static final String ADMIN = "/api/admin/v2";
    private static final String ORGANIZER = "/api/organizer/manage/v2";
    private static final String ACCESS = "http://identity/internal/split/v1/";
    private static final OffsetDateTime FROM = OffsetDateTime.parse("2030-05-10T00:00:00+07:00");
    private static final OffsetDateTime TO = FROM.plusDays(7);

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    private static JdbcTemplate jdbc;
    private final UUID actor = UUID.randomUUID();
    private final UUID owner = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();
    private final UUID space = UUID.randomUUID();
    private MockRestServiceServer identity;
    private MockMvc mvc;

    @BeforeAll
    static void migrate() {
        var source = new DriverManagerDataSource(POSTGRES.getJdbcUrl(), POSTGRES.getUsername(), POSTGRES.getPassword());
        Flyway.configure().dataSource(source).load().migrate();
        jdbc = new JdbcTemplate(source);
    }

    @BeforeEach
    void setup() {
        var json = new ObjectMapper().findAndRegisterModules().disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        var http = RestClient.builder();
        identity = MockRestServiceServer.bindTo(http).build();
        var operations = new WorkspaceOperations(new JdbcWorkspaceOperationsStore(jdbc));
        var performanceStore = new JdbcPerformanceStore(jdbc, json);
        var review = new PerformancePublicationReview(performanceStore, new JdbcPerformanceReviewStore(jdbc, json),
                new PerformanceCatalog(performanceStore,
                        new org.ticketbox.catalog.classification.application.ClassificationQuery(
                                new org.ticketbox.catalog.classification.infrastructure.JdbcClassificationStore(jdbc)), "*"));
        mvc = MockMvcBuilders.standaloneSetup(new WorkspaceOperationsController(operations),
                        new PerformancePublicationReviewController(review))
                .setControllerAdvice(new GlobalExceptionHandler())
                .setMessageConverters(new MappingJackson2HttpMessageConverter(json))
                .addInterceptors(new OrganizationAccess(http.build(), "http://identity"))
                .build();

        UUID venue = UUID.randomUUID();
        jdbc.update("INSERT INTO venues(id,organization_id,name,address) VALUES (?,?,'Theater','District One')", venue, owner);
        jdbc.update("INSERT INTO venue_spaces(id,venue_id,name) VALUES (?,?,'Stage')", space, venue);
    }

    @Test
    void directoryPaginatesEventsBeforeJoiningPerformancesAndRetainsLegacyLinks() throws Exception {
        admin(5);
        UUID empty = event(owner, "Fixture no schedule", FROM);
        UUID event = event(owner, "Fixture two shows", FROM.minusDays(1));
        UUID draft = show(event, FROM.plusDays(1), "DRAFT", false, true);
        UUID otherDraft = show(event, FROM.plusDays(2), "DRAFT", false, true);
        UUID legacy = legacy();
        event(other, "Fixture from another organization", FROM.plusDays(1));

        var directory = ADMIN + "/events";
        mvc.perform(request(directory).param("query", "fixture").param("organizationId", owner.toString()).param("size", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(3))
                .andExpect(jsonPath("$.data.content[0].id").value(empty.toString()))
                .andExpect(jsonPath("$.data.content[1].performanceCount").value(2));
        mvc.perform(request(directory).param("organizationId", owner.toString()).param("size", "2").param("page", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(3))
                .andExpect(jsonPath("$.data.content.length()").value(1))
                .andExpect(jsonPath("$.data.content[0].legacyConcertId").value(legacy.toString()));
        mvc.perform(request(directory).param("organizationId", owner.toString()).param("size", "2").param("page", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(3))
                .andExpect(jsonPath("$.data.content.length()").value(0));
        mvc.perform(request(directory).param("organizationId", owner.toString()).param("status", "PREPARING").param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(2));
        var detail = mvc.perform(request(directory + "/" + event)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(event.toString()))
                .andExpect(jsonPath("$.data.performances[0].id").value(draft.toString()))
                .andExpect(jsonPath("$.data.performances[1].id").value(otherDraft.toString()))
                .andReturn().getResponse();
        assertThat(detail.getHeader(HttpHeaders.CACHE_CONTROL)).isEqualTo("no-store");
    }

    @Test
    void reportUsesHalfOpenBoundsAndCountsOnlyPublicOpenUnsuspendedSales() throws Exception {
        admin(6);
        UUID event = event(owner, "Boundary performances", FROM);
        UUID startsAtBound = show(event, FROM, "SOLD_OUT", false, true);
        show(event, TO, "ON_SALE", false, true);
        UUID active = show(event, FROM.plusDays(2), "ON_SALE", false, true);
        UUID paused = show(event, FROM.plusDays(3), "ON_SALE", true, true);
        show(event, FROM.plusDays(4), "ON_SALE", false, false);
        show(event, FROM.plusDays(5), "DRAFT", false, true);
        show(event, FROM.plusDays(6), "CANCELLED", false, true);
        var report = ADMIN + "/operations-report";
        mvc.perform(request(report).param("eventId", event.toString()).param("status", "UPCOMING")
                        .param("from", FROM.toString()).param("to", TO.toString()).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(4))
                .andExpect(jsonPath("$.data.content[0].id").value(startsAtBound.toString()));
        mvc.perform(request(report).param("eventId", event.toString()).param("status", "ON_SALE_NOW")
                        .param("asOf", FROM.toString()).param("to", TO.toString()).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(2))
                .andExpect(jsonPath("$.data.content[0].id").value(active.toString()))
                .andExpect(jsonPath("$.data.content[0].sales").value("ON_SALE"))
                .andExpect(jsonPath("$.data.content[0].ticketingAcknowledged").value(true))
                .andExpect(jsonPath("$.data.content[0].checkinAcknowledged").value(false));
        mvc.perform(request(report).param("eventId", event.toString()).param("status", "SALES_PAUSED")
                        .param("from", FROM.toString()).param("to", TO.toString()).param("size", "5"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].id").value(paused.toString()))
                .andExpect(jsonPath("$.data.content[0].salesSuspended").value(true));
        mvc.perform(request(report).param("from", TO.toString()).param("to", FROM.toString()))
                .andExpect(status().isBadRequest());
        mvc.perform(request(report).param("from", FROM.toString()).param("to", FROM.plusYears(3).toString()))
                .andExpect(status().isBadRequest());
        UUID legacy = legacy();
        mvc.perform(request(report).param("concertId", legacy.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].legacyConcertId").value(legacy.toString()));
    }

    @Test
    void badgesAgeWithTheServerClockAndFollowOneRuleSet() throws Exception {
        admin(4);
        OffsetDateTime now = OffsetDateTime.now();
        UUID event = event(owner, "Badge shows", now.minusDays(30));
        UUID ended = badgeShow(event, "ON_SALE", now.minusHours(5), now.minusHours(3), now.minusDays(2), now.minusHours(6));
        UUID closed = badgeShow(event, "ON_SALE", now.plusDays(2), now.plusDays(2).plusHours(2), now.minusDays(2), now.minusHours(1));
        UUID live = badgeShow(event, "ON_SALE", now.minusHours(1), now.plusHours(2), now.minusDays(2), now.minusHours(1));
        UUID open = badgeShow(event, "ON_SALE", now.plusDays(1), now.plusDays(1).plusHours(2), now.minusDays(2), now.plusDays(1));
        UUID soldOut = badgeShow(event, "SOLD_OUT", now.plusDays(3), now.plusDays(3).plusHours(2), now.minusDays(2), now.plusDays(3));
        UUID early = badgeShow(event, "ON_SALE", now.plusDays(4), now.plusDays(4).plusHours(2), now.plusDays(1), now.plusDays(3));
        UUID suspended = badgeShow(event, "ON_SALE", now.plusDays(5), now.plusDays(5).plusHours(2), now.minusDays(1), now.plusDays(4));
        jdbc.update("UPDATE performances SET sales_suspended = true WHERE id = ?", suspended);
        UUID completed = badgeShow(event, "COMPLETED", now.plusDays(6), now.plusDays(6).plusHours(2), now.minusDays(2), now.plusDays(5));
        UUID cancelled = badgeShow(event, "CANCELLED", now.plusDays(7), now.plusDays(7).plusHours(2), now.minusDays(2), now.plusDays(6));
        UUID draft = badgeShow(event, "DRAFT", now.plusDays(8), now.plusDays(8).plusHours(2), now.plusDays(1), now.plusDays(7));
        UUID inReview = badgeShow(event, "DRAFT", now.plusDays(9), now.plusDays(9).plusHours(2), now.plusDays(1), now.plusDays(8));
        review(inReview, "SUBMITTED", null, now);
        UUID releasing = badgeShow(event, "DRAFT", now.plusDays(10), now.plusDays(10).plusHours(2), now.plusDays(1), now.plusDays(9));
        review(releasing, "SCHEDULED", null, now);
        UUID changes = badgeShow(event, "DRAFT", now.plusDays(11), now.plusDays(11).plusHours(2), now.plusDays(1), now.plusDays(10));
        review(changes, "CHANGES_REQUESTED", "Fix the map", now);

        var detail = mvc.perform(request(ADMIN + "/events/" + event)).andExpect(status().isOk());
        var expected = new String[][] {
                {ended.toString(), "ENDED", "SALES_CLOSED"}, {closed.toString(), "SCHEDULED", "SALES_CLOSED"},
                {live.toString(), "LIVE", "SALES_CLOSED"}, {open.toString(), "SCHEDULED", "ON_SALE"}, {soldOut.toString(), "SCHEDULED", "SOLD_OUT"},
                {early.toString(), "SCHEDULED", "NOT_ON_SALE"}, {suspended.toString(), "SCHEDULED", "NOT_ON_SALE"},
                {completed.toString(), "ENDED", "SALES_CLOSED"}, {cancelled.toString(), "CANCELLED", "NOT_ON_SALE"},
                {draft.toString(), "DRAFT", "NOT_ON_SALE"}, {inReview.toString(), "IN_REVIEW", "NOT_ON_SALE"},
                {releasing.toString(), "SCHEDULED", "NOT_ON_SALE"}, {changes.toString(), "DRAFT", "NOT_ON_SALE"}};
        for (var row : expected) {
            String path = "$.data.performances[?(@.id=='" + row[0] + "')]";
            detail.andExpect(jsonPath(path + ".lifecycle").value(row[1])).andExpect(jsonPath(path + ".sales").value(row[2]));
        }
        // The event shows the earliest performance that has not ended or been cancelled: the live one, whose sale closed at the start.
        detail.andExpect(jsonPath("$.data.lifecycle").value("LIVE")).andExpect(jsonPath("$.data.sales").value("SALES_CLOSED"));

        UUID finished = event(owner, "Badge finished", now.minusDays(29));
        badgeShow(finished, "ON_SALE", now.minusDays(3), now.minusDays(3).plusHours(2), now.minusDays(9), now.minusDays(4));
        badgeShow(finished, "ON_SALE", now.minusDays(2), now.minusDays(2).plusHours(2), now.minusDays(9), now.minusDays(3));
        UUID bare = event(owner, "Badge bare", now.minusDays(28));
        mvc.perform(request(ADMIN + "/events").param("query", "badge ").param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[?(@.id=='" + event + "')].lifecycle").value("LIVE"))
                .andExpect(jsonPath("$.data.content[?(@.id=='" + finished + "')].lifecycle").value("ENDED"))
                .andExpect(jsonPath("$.data.content[?(@.id=='" + finished + "')].sales").value("SALES_CLOSED"))
                .andExpect(jsonPath("$.data.content[?(@.id=='" + bare + "')].lifecycle").value("DRAFT"))
                .andExpect(jsonPath("$.data.content[?(@.id=='" + bare + "')].sales").value("NOT_ON_SALE"));

        // On sale now and the next seven days use the same rules as the badges.
        var report = ADMIN + "/operations-report";
        mvc.perform(request(report).param("eventId", event.toString()).param("status", "ON_SALE_NOW").param("size", "50"))
                .andExpect(jsonPath("$.data.totalElements").value(2))
                .andExpect(jsonPath("$.data.content[*].sales", org.hamcrest.Matchers.everyItem(
                        org.hamcrest.Matchers.anyOf(org.hamcrest.Matchers.is("ON_SALE"),
                                org.hamcrest.Matchers.is("SOLD_OUT")))));
        mvc.perform(request(report).param("eventId", event.toString()).param("status", "UPCOMING").param("size", "50"))
                .andExpect(jsonPath("$.data.content[*].lifecycle", org.hamcrest.Matchers.everyItem(
                        org.hamcrest.Matchers.anyOf(org.hamcrest.Matchers.is("SCHEDULED"),
                                org.hamcrest.Matchers.is("LIVE")))))
                .andExpect(jsonPath("$.data.content[?(@.id=='" + live + "')].lifecycle").value("LIVE"))
                .andExpect(jsonPath("$.data.content[?(@.id=='" + ended + "')]").isEmpty())
                .andExpect(jsonPath("$.data.content[?(@.id=='" + early + "')]").isNotEmpty())
                .andExpect(jsonPath("$.data.content[?(@.id=='" + inReview + "')]").isEmpty());
    }

    @Test
    void reviewFiltersUseCurrentRevisionForEachShowAndCountDistinctEventsNeedingChanges() throws Exception {
        admin(1);
        organization("EVENTS", 1);
        UUID event = event(owner, "Mixed decisions", FROM);
        UUID resubmitted = show(event, FROM.plusDays(1), "DRAFT", false, true);
        UUID changes = show(event, FROM.plusDays(2), "DRAFT", false, true);
        UUID moreChanges = show(event, FROM.plusDays(3), "DRAFT", false, true);
        UUID superseded = show(event, FROM.plusDays(4), "DRAFT", false, true);
        review(resubmitted, "CHANGES_REQUESTED", "Obsolete reason", FROM.minusDays(1));
        review(resubmitted, "SUBMITTED", null, FROM);
        review(changes, "CHANGES_REQUESTED", "Confirm venue", FROM);
        review(moreChanges, "CHANGES_REQUESTED", "Confirm time", FROM.minusDays(1));
        review(superseded, "SUBMITTED", null, FROM.minusDays(1));
        review(superseded, "SUPERSEDED", null, FROM);
        UUID legacy = legacy();
        UUID legacyReview = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO concert_publication_reviews(id,concert_id,snapshot,publish_at,state,submitted_by,submitted_at)
                VALUES (?,?,'{}',?,'SUBMITTED',?,?)
                """, legacyReview, legacy, FROM, actor, FROM);
        mvc.perform(request(ADMIN + "/review-directory").param("organizationId", owner.toString()).param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(2))
                .andExpect(jsonPath("$.data.content[0].revision").value(legacyReview.toString()))
                .andExpect(jsonPath("$.data.content[0].model").value("LEGACY"));
        mvc.perform(organizer(ORGANIZER + "/event-directory").param("status", "CHANGES_REQUESTED"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].changeReason").value("Confirm venue"))
                .andExpect(jsonPath("$.data.content[0].actionPerformanceId").value(changes.toString()));
        identity.verify();
    }

    @Test
    void adminCanReadTheCurrentSubmittedRevisionDirectly() throws Exception {
        admin(1);
        UUID event = event(owner, "Submitted performance", FROM);
        UUID performance = show(event, FROM.plusDays(1), "DRAFT", false, true);
        review(performance, "SUPERSEDED", null, FROM.minusDays(1));
        UUID current = review(performance, "SUBMITTED", null, FROM);

        mvc.perform(request(ADMIN + "/performance-reviews/" + performance))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.id").value(current.toString()))
                .andExpect(jsonPath("$.data.performanceId").value(performance.toString()));
        identity.verify();
    }

    @Test
    void adminReadsRejectMalformedFiltersAndPageParameters() throws Exception {
        admin(4);
        mvc.perform(request(ADMIN + "/operations-report").param("from", "2030-05-10"))
                .andExpect(status().isBadRequest());
        mvc.perform(request(ADMIN + "/events").param("page", "bogus"))
                .andExpect(status().isBadRequest());
        mvc.perform(request(ADMIN + "/events").param("size", "101"))
                .andExpect(status().isBadRequest());
        mvc.perform(request(ADMIN + "/events/invalid")).andExpect(status().isBadRequest());
        identity.verify();
    }

    @Test
    void organizerCannotUseAnotherOrganizationsIdentifiersOrInsufficientGrant() throws Exception {
        organization("FINANCE", 1);
        mvc.perform(organizer(ORGANIZER + "/event-directory")).andExpect(status().isForbidden());
        identity.verify();
        identity.reset();

        organization("EVENTS", 4);
        UUID foreignEvent = event(other, "Foreign event", FROM);
        UUID foreignShow = show(foreignEvent, TO, "ON_SALE", false, true);
        mvc.perform(organizer(ORGANIZER + "/event-directory").param("organizationId", other.toString()))
                .andExpect(status().isForbidden());
        mvc.perform(organizer(ORGANIZER + "/operations-report").param("eventId", foreignEvent.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        mvc.perform(organizer(ORGANIZER + "/operations-report").param("performanceId", foreignShow.toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.totalElements").value(0));
        mvc.perform(organizer(ORGANIZER + "/operations-report").param("organizationId", other.toString()))
                .andExpect(status().isForbidden());
        identity.verify();
    }

    @Test
    void platformReadsRequireCurrentPlatformAccess() throws Exception {
        identity.expect(requestTo(ACCESS + "platform-access")).andRespond(withStatus(HttpStatus.FORBIDDEN));
        mvc.perform(request(ADMIN + "/events")).andExpect(status().isForbidden());
        identity.verify();
    }

    private MockHttpServletRequestBuilder request(String path) {
        return get(path).principal(() -> actor.toString()).header(HttpHeaders.AUTHORIZATION, "Bearer fixture");
    }

    private MockHttpServletRequestBuilder organizer(String path) {
        return request(path).header("X-Organization-Id", owner);
    }

    private void admin(int calls) {
        identity.expect(ExpectedCount.times(calls), requestTo(ACCESS + "platform-access"))
                .andRespond(withStatus(HttpStatus.NO_CONTENT));
    }

    private void organization(String grant, int calls) {
        identity.expect(ExpectedCount.times(calls), requestTo(ACCESS + "organization-access/" + owner))
                .andRespond(withSuccess("""
                        {"accountId":"%s","organizationId":"%s","grants":["%s"]}
                        """.formatted(actor, owner, grant), MediaType.APPLICATION_JSON));
    }

    private UUID event(UUID organization, String title, OffsetDateTime created) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO events(id,organization_id,title,created_at) VALUES (?,?,?,?)",
                id, organization, title, created);
        return id;
    }

    private UUID legacy() {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO concerts(id,organization_id,title,venue_name,venue_address,event_date,sale_start_at,
                                     sale_end_at,status,created_by,created_at)
                VALUES (?,?,'Fixture legacy','Theater','District One',?,?,?,'ON_SALE',?,?)
                """, id, owner, FROM.plusDays(1), FROM.minusDays(2), FROM, actor, FROM.minusDays(2));
        return id;
    }

    private UUID show(UUID event, OffsetDateTime start, String state, boolean suspended, boolean visible) {
        UUID id = UUID.randomUUID();
        int version = "DRAFT".equals(state) ? 0 : 1;
        jdbc.update("""
                INSERT INTO performances(id,event_id,venue_space_id,starts_at,ends_at,timezone,
                                         sale_start_at,sale_end_at,status,sales_suspended,public_visible,sale_version)
                VALUES (?,?,?,?,?,'Asia/Ho_Chi_Minh',?,?,?,?,?,?)
                """, id, event, space, start, start.plusHours(2), FROM.minusDays(2), start.minusHours(1),
                state, suspended, visible, version);
        if (version > 0) {
            jdbc.update("""
                    INSERT INTO performance_sale_publications(performance_id,version,payload,actor_id,ticketing_ack)
                    VALUES (?,1,'{}',?,true)
                    """, id, actor);
        }
        return id;
    }

    private UUID badgeShow(UUID event, String state, OffsetDateTime start, OffsetDateTime end,
                           OffsetDateTime saleStart, OffsetDateTime saleEnd) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO performances(id,event_id,venue_space_id,starts_at,ends_at,timezone,
                                         sale_start_at,sale_end_at,status,sales_suspended,public_visible,sale_version)
                VALUES (?,?,?,?,?,'Asia/Ho_Chi_Minh',?,?,?,false,true,0)
                """, id, event, space, start, end, saleStart, saleEnd, state);
        return id;
    }

    private UUID review(UUID performance, String state, String reason, OffsetDateTime submitted) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO performance_publication_reviews(id,performance_id,submitted_by,submitted_at,publish_at,
                        sale_version,layout_version,event_draft_version,schedule_draft_version,summary,state,reason)
                VALUES (?,?,?,?,?,0,0,0,0,'{}',?,?)
                """, id, performance, actor, submitted, FROM.plusDays(1), state, reason);
        return id;
    }
}
