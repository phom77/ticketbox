package org.ticketbox.ticketing.order.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.ticketbox.shared.event.RemoteNotificationRequested;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.RabbitMQContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.ticketing.application.port.identity.UserContactPort;
import org.ticketbox.ticketing.application.port.identity.UserContactView;
import org.ticketbox.ticketing.infrastructure.integration.notification.ConfirmedMessagePublisher;
import org.ticketbox.ticketing.order.web.AdminOrderController;
import org.ticketbox.ticketing.web.GlobalExceptionHandler;
import org.ticketbox.ticketing.web.security.OrganizationAccess;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.MOCK,
        properties = {
            "spring.datasource.hikari.data-source-properties.socketTimeout=30",
            "split.token=ticketing-test-split-token-at-least-32-chars",
            "ticketbox.payments.service-token=ticketing-test-payment-token-at-least-32-chars",
            "ticketbox.notifications.service-token=ticketing-test-notification-token-at-least-32-chars",
            "ticketbox.notifications.mode=remote",
            "ticketbox.payments.dispatch-interval-ms=3600000",
            "ticketbox.events.recovery-interval-ms=3600000",
            "split.ticket-interval-ms=3600000",
            "ticketbox.transfers.expiry-delay-ms=3600000",
            "ticketbox.refund-requests.handoff-delay-ms=3600000",
            "ticketbox.orders.expiration.fixed-delay-ms=3600000",
            "ticketbox.holds.cleanup-interval-ms=3600000",
            "spring.rabbitmq.listener.simple.auto-startup=false",
            "ticketbox.security.jwt.secret=phase1-test-fixture-secret-with-at-least-sixty-four-characters-local-only"
        })
@Testcontainers
class AdminOrderToolsIntegrationTest {
    private static final String BOM = String.valueOf((char) 0xFEFF);

    @Autowired private AdminOrderController controller;
    @Autowired private org.ticketbox.ticketing.order.web.OrganizerOrderController organizerController;
    @Autowired private JdbcTemplate jdbc;
    @MockBean private ConfirmedMessagePublisher publisher;
    @MockBean private UserContactPort identity;

    private MockMvc web;
    private final UUID admin = UUID.randomUUID();
    private final UUID buyer = UUID.randomUUID();

    @BeforeEach
    void setUp() {
        reset(publisher, identity);
        when(identity.findById(buyer)).thenReturn(Optional.of(new UserContactView(buyer, "buyer@example.com", "Bui", "AUDIENCE")));
        web = MockMvcBuilders.standaloneSetup(controller).setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test
    void exportFiltersEscapesCellsAndReportsNoTruncation() throws Exception {
        Fixture paid = order("PAID", "=HYPERLINK(\"http://evil\"),x", "VALID");
        Fixture waiting = order("AWAITING_PAYMENT", "Quiet show", null);

        MockHttpServletResponse response = send(get("/api/admin/orders/export").param("concertId", paid.concert.toString())
                .param("status", "PAID").param("provider", "MOCK").param("buyerId", buyer.toString()));
        String csv = new String(response.getContentAsByteArray(), StandardCharsets.UTF_8);

        assertThat(response.getStatus()).isEqualTo(200);
        assertThat(response.getContentType()).startsWith("text/csv");
        assertThat(response.getHeader("X-Export-Truncated")).isEqualTo("false");
        assertThat(response.getHeader("Content-Disposition")).matches("attachment; filename=orders-\\d{8}\\.csv");
        assertThat(csv).startsWith(BOM + "reference,created_at,paid_at,buyer_email,event,performance,provider,status,tickets,total,currency");
        assertThat(csv.lines()).hasSize(2);
        // The title starts with = so it is neutralised and its quotes are doubled.
        assertThat(csv).contains("\"'=HYPERLINK(\"\"http://evil\"\"),x\"");
        assertThat(csv).contains("\"buyer@example.com\"", "\"PAID\"", "\"100000\"", "\"VND\"");

        String all = new String(send(get("/api/admin/orders/export").param("concertId", waiting.concert.toString()))
                .getContentAsByteArray(), StandardCharsets.UTF_8);
        assertThat(all).contains("\"AWAITING_PAYMENT\"").doesNotContain("HYPERLINK");
        assertThat(send(get("/api/admin/orders/export").param("status", "NOPE")).getStatus()).isEqualTo(400);

        // The date range is inclusive in Asia/Ho_Chi_Minh: today keeps the order, last week does not.
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        String inRange = new String(send(get("/api/admin/orders/export").param("concertId", paid.concert.toString())
                .param("from", today.toString()).param("to", today.toString())).getContentAsByteArray(), StandardCharsets.UTF_8);
        String outOfRange = new String(send(get("/api/admin/orders/export").param("concertId", paid.concert.toString())
                .param("from", today.minusDays(7).toString()).param("to", today.minusDays(6).toString()))
                .getContentAsByteArray(), StandardCharsets.UTF_8);
        assertThat(inRange.lines()).hasSize(2);
        assertThat(outOfRange.lines()).hasSize(1);
    }

    @Test
    void organizerOrdersAreScopedToTheOrganizationFilteredPagedAndExported() throws Exception {
        UUID organization = UUID.randomUUID();
        Fixture mine = order("PAID", "Mine", "VALID");
        Fixture foreign = order("PAID", "Foreign", "VALID");
        jdbc.update("UPDATE concerts SET organization_id=? WHERE id=?", organization, mine.concert);
        MockMvc organizer = MockMvcBuilders.standaloneSetup(organizerController)
                .setControllerAdvice(new GlobalExceptionHandler()).build();
        var zone = java.time.ZoneId.of("Asia/Ho_Chi_Minh");
        java.util.function.Function<String, MockHttpServletRequestBuilder> request = path -> get(path)
                .requestAttr(OrganizationAccess.ORGANIZATION, organization)
                .requestAttr(OrganizationAccess.REPORTING_ZONE, zone);
        String reference = jdbc.queryForObject("SELECT reference_code FROM orders WHERE id=?", String.class, mine.order);
        jdbc.update("UPDATE orders SET payment_url='https://pay.example/checkout/secret', paid_at=now() WHERE id=?",
                mine.order);

        String page = organizer.perform(request.apply("/api/organizer/manage/orders").param("page", "0").param("size", "5"))
                .andReturn().getResponse().getContentAsString();
        assertThat(page).contains(mine.order.toString(), "\"totalElements\":1").doesNotContain(foreign.order.toString());
        String legacy = organizer.perform(request.apply("/api/organizer/manage/orders")).andReturn().getResponse()
                .getContentAsString();
        assertThat(legacy).contains(mine.order.toString()).doesNotContain(foreign.order.toString());
        // Organizers never receive the buyer's checkout link; the detail carries the payment time.
        assertThat(page).doesNotContain("pay.example");
        assertThat(legacy).doesNotContain("pay.example");
        String detail = organizer.perform(request.apply("/api/organizer/manage/orders/" + mine.order)).andReturn()
                .getResponse().getContentAsString();
        assertThat(detail).contains("\"paidAt\"", "\"currency\":\"VND\"").doesNotContain("pay.example");
        String byPrefix = organizer.perform(request.apply("/api/organizer/manage/orders").param("q", reference.toLowerCase()))
                .andReturn().getResponse().getContentAsString();
        assertThat(byPrefix).contains(mine.order.toString());
        // A foreign concert id yields nothing rather than another organization's orders.
        assertThat(organizer.perform(request.apply("/api/organizer/manage/orders").param("page", "0")
                .param("concertId", foreign.concert.toString())).andReturn().getResponse().getContentAsString())
                .contains("\"totalElements\":0");
        java.time.LocalDate today = java.time.LocalDate.now(zone);
        assertThat(organizer.perform(request.apply("/api/organizer/manage/orders").param("page", "0")
                .param("from", today.minusDays(7).toString()).param("to", today.minusDays(6).toString()))
                .andReturn().getResponse().getContentAsString()).contains("\"totalElements\":0");

        MvcResult exported = organizer.perform(request.apply("/api/organizer/manage/orders/export")).andReturn();
        if (exported.getRequest().isAsyncStarted()) exported.getAsyncResult(30_000);
        MockHttpServletResponse csv = exported.getResponse();
        String body = new String(csv.getContentAsByteArray(), StandardCharsets.UTF_8);
        assertThat(csv.getStatus()).isEqualTo(200);
        assertThat(csv.getHeader("X-Export-Truncated")).isEqualTo("false");
        assertThat(csv.getHeader("Cache-Control")).contains("no-store");
        assertThat(body.lines()).hasSize(2);
        assertThat(body).contains("\"Mine\"").doesNotContain("Foreign");
    }

    @Test
    void exportKeepsTheNewestTenThousandAndSaysSo() throws Exception {
        UUID concert = concert("Bulk");
        jdbc.update("""
                INSERT INTO orders(id,user_id,concert_id,status,total_amount,idempotency_key,created_at)
                SELECT gen_random_uuid(),?,?,'EXPIRED',1000,gen_random_uuid()::text,now()-(g||' seconds')::interval
                  FROM generate_series(1,10001) g
                """, buyer, concert);

        MockHttpServletResponse response = send(get("/api/admin/orders/export").param("concertId", concert.toString()));

        assertThat(response.getHeader("X-Export-Truncated")).isEqualTo("true");
        assertThat(new String(response.getContentAsByteArray(), StandardCharsets.UTF_8).lines().count()).isEqualTo(10_001);
    }

    @Test
    void adminOrderResponsesCarryTheCurrency() throws Exception {
        Fixture fixture = order("PAID", "Currency show", "VALID");

        String list = send(get("/api/admin/orders").param("concertId", fixture.concert.toString())).getContentAsString();
        String page = send(get("/api/admin/orders").param("concertId", fixture.concert.toString()).param("page", "0"))
                .getContentAsString();
        String detail = send(get("/api/admin/orders/" + fixture.order)).getContentAsString();

        assertThat(list).contains("\"currency\":\"VND\"");
        assertThat(page).contains("\"currency\":\"VND\"");
        assertThat(detail).contains("\"currency\":\"VND\"");
    }

    @Test
    void resendPublishesOneFreshCommandAndShowsInTheTimeline() throws Exception {
        Fixture fixture = order("PAID", "Resend show", "VALID");
        String url = "/api/admin/orders/" + fixture.order + "/ticket-email";

        MockHttpServletResponse first = send(post(url).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\" Buyer did not receive the email \"}"));

        assertThat(first.getStatus()).isEqualTo(202);
        assertThat(first.getContentAsString()).contains("requestedAt");
        var command = ArgumentCaptor.forClass(Object.class);
        verify(publisher, timeout(15_000).times(1)).publish(eq("notification.commands.v1"), command.capture(), any());
        var sent = (RemoteNotificationRequested) command.getValue();
        assertThat(sent.eventType()).isEqualTo("ticketing.order-confirmed");
        assertThat(sent.eventId()).isNotNull();
        assertThat(sent.payload()).containsEntry("orderId", fixture.order);

        MockHttpServletResponse again = send(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"again\"}"));
        assertThat(again.getStatus()).isEqualTo(429);
        assertThat(again.getContentAsString()).contains("error.order.resend-too-soon");
        verify(publisher, after(1_000).times(1)).publish(any(), any(), any());

        String timeline = send(get("/api/admin/orders/" + fixture.order + "/timeline")).getContentAsString();
        assertThat(timeline).contains("TICKET_EMAIL_RESENT", "Buyer did not receive the email", admin.toString());
        assertThat(jdbc.queryForObject("SELECT status FROM orders WHERE id=?", String.class, fixture.order)).isEqualTo("PAID");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM tickets WHERE user_id=? AND concert_id=?", Integer.class, buyer,
                fixture.concert)).isEqualTo(1);

        // A later resend, once the two minutes have passed, publishes a command with a new id.
        jdbc.update("UPDATE order_ticket_email_resends SET requested_at = requested_at - interval '3 minutes' WHERE order_id=?",
                fixture.order);
        assertThat(send(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"later\"}")).getStatus())
                .isEqualTo(202);
        var all = ArgumentCaptor.forClass(Object.class);
        verify(publisher, timeout(15_000).times(2)).publish(eq("notification.commands.v1"), all.capture(), any());
        assertThat(all.getAllValues().stream().map(v -> ((RemoteNotificationRequested) v).eventId()).distinct()).hasSize(2);
    }

    @Test
    void concurrentResendsForOneOrderPublishOnce() throws Exception {
        Fixture fixture = order("PAID", "Concurrent resend", "VALID");
        String url = "/api/admin/orders/" + fixture.order + "/ticket-email";
        var start = new java.util.concurrent.CountDownLatch(1);
        var pool = java.util.concurrent.Executors.newFixedThreadPool(4);
        try {
            List<java.util.concurrent.Future<Integer>> calls = new java.util.ArrayList<>();
            for (int i = 0; i < 4; i++) {
                calls.add(pool.submit(() -> {
                    start.await();
                    return send(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"race\"}"))
                            .getStatus();
                }));
            }
            start.countDown();
            List<Integer> statuses = new java.util.ArrayList<>();
            for (var call : calls) statuses.add(call.get(30, java.util.concurrent.TimeUnit.SECONDS));
            assertThat(statuses).containsOnly(202, 429).filteredOn(s -> s == 202).hasSize(1);
        } finally {
            pool.shutdownNow();
        }
        verify(publisher, timeout(15_000).times(1)).publish(eq("notification.commands.v1"), any(), any());
        verify(publisher, after(1_000).times(1)).publish(any(), any(), any());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM order_ticket_email_resends WHERE order_id=?", Integer.class,
                fixture.order)).isEqualTo(1);
    }

    @Test
    void resendRefusesOrdersThatCannotBeSentAndBadReasons() throws Exception {
        Fixture unpaid = order("AWAITING_PAYMENT", "Unpaid", "VALID");
        Fixture cancelled = order("PAID", "Cancelled tickets", "CANCELLED");
        Fixture paid = order("PAID", "Reason checks", "VALID");
        String body = "{\"reason\":\"help\"}";

        for (Fixture refused : List.of(unpaid, cancelled)) {
            MockHttpServletResponse response = send(post("/api/admin/orders/" + refused.order + "/ticket-email")
                    .contentType(MediaType.APPLICATION_JSON).content(body));
            assertThat(response.getStatus()).isEqualTo(409);
            assertThat(response.getContentAsString()).contains("error.order.tickets-not-resendable");
        }
        String url = "/api/admin/orders/" + paid.order + "/ticket-email";
        assertThat(send(post(url)).getStatus()).isEqualTo(400);
        assertThat(send(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"  \"}")).getStatus()).isEqualTo(400);
        assertThat(send(post(url).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"" + "x".repeat(501) + "\"}"))
                .getStatus()).isEqualTo(400);
        assertThat(send(post("/api/admin/orders/" + UUID.randomUUID() + "/ticket-email")
                .contentType(MediaType.APPLICATION_JSON).content(body)).getStatus()).isEqualTo(404);
        verify(publisher, after(500).times(0)).publish(any(), any(), any());
        assertThat(jdbc.queryForObject("SELECT count(*) FROM order_ticket_email_resends", Integer.class)).isZero();
    }

    private MockHttpServletResponse send(MockHttpServletRequestBuilder request) throws Exception {
        MvcResult result = web.perform(request.principal(new UsernamePasswordAuthenticationToken(admin.toString(), null, List.of())))
                .andReturn();
        if (result.getRequest().isAsyncStarted()) result.getAsyncResult(30_000);
        return result.getResponse();
    }

    private record Fixture(UUID concert, UUID order) {}

    private UUID concert(String title) {
        UUID concert = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO concerts(id,title,venue_name,venue_address,event_date,doors_open_at,
                    sale_start_at,sale_end_at,status,created_by,organization_id)
                VALUES(?,?,?,?,now()+interval '3 days',now()+interval '3 days',
                    now()-interval '1 day',now()+interval '1 day','ON_SALE',?,?)
                """, concert, title, "Venue", "Address", UUID.randomUUID(), UUID.randomUUID());
        return concert;
    }

    private Fixture order(String status, String title, String ticketStatus) {
        UUID concert = concert(title);
        UUID type = UUID.randomUUID();
        UUID order = UUID.randomUUID();
        UUID item = UUID.randomUUID();
        jdbc.update("INSERT INTO ticket_types(id,concert_id,name,price,total_quantity,available_qty,max_per_account,zone_color,is_active)"
                + " VALUES(?,?,'General',100000,10,9,4,'#123456',true)", type, concert);
        jdbc.update("INSERT INTO ticket_inventory(ticket_type_id,total_quantity,available_qty,active) VALUES (?,10,9,true)", type);
        jdbc.update("INSERT INTO orders(id,user_id,concert_id,status,total_amount,idempotency_key,paid_at,payment_provider,payment_ref)"
                + " VALUES(?,?,?,?,100000,?,?,'MOCK',?)", order, buyer, concert, status, UUID.randomUUID().toString(),
                "PAID".equals(status) ? java.sql.Timestamp.from(java.time.Instant.now()) : null, "pay-" + order);
        jdbc.update("INSERT INTO order_items(id,order_id,ticket_type_id,quantity,unit_price,subtotal) VALUES(?,?,?,1,100000,100000)",
                item, order, type);
        if (ticketStatus != null) {
            UUID ticket = UUID.randomUUID();
            jdbc.update("INSERT INTO tickets(id,order_item_id,ticket_type_id,concert_id,user_id,qr_code,qr_secret,status)"
                    + " VALUES(?,?,?,?,?,?,?,?)", ticket, item, type, concert, buyer, "qr-" + ticket, "secret-" + ticket, ticketStatus);
        }
        jdbc.update("INSERT INTO order_events(order_id,stream_version,event_type,payload)"
                + " SELECT id,1,'OrderImported',order_projection_snapshot(id) FROM orders WHERE id=?", order);
        return new Fixture(concert, order);
    }

    @Container static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Container static GenericContainer<?> redis = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);

    @Container static RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:3-management");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
        registry.add("spring.flyway.user", postgres::getUsername);
        registry.add("spring.flyway.password", postgres::getPassword);
        registry.add("spring.data.redis.host", redis::getHost);
        registry.add("spring.data.redis.port", () -> redis.getFirstMappedPort());
        registry.add("spring.rabbitmq.host", rabbit::getHost);
        registry.add("spring.rabbitmq.port", rabbit::getAmqpPort);
        registry.add("spring.rabbitmq.username", rabbit::getAdminUsername);
        registry.add("spring.rabbitmq.password", rabbit::getAdminPassword);
    }
}
