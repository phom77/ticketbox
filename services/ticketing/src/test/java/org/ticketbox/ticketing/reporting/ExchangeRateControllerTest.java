package org.ticketbox.ticketing.reporting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.sun.net.httpserver.HttpServer;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClient;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.RabbitMQContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.ticketing.application.error.AppException;
import org.ticketbox.ticketing.application.error.ErrorCode;
import org.ticketbox.ticketing.application.port.identity.UserContactPort;
import org.ticketbox.ticketing.infrastructure.integration.payment.PaymentRemoteClient;
import org.ticketbox.ticketing.order.application.OrderService;
import org.ticketbox.ticketing.order.application.RefundOrderEffects;
import org.ticketbox.ticketing.order.application.port.RefundProviders;
import org.ticketbox.ticketing.reporting.application.SalesReportService;
import org.ticketbox.ticketing.reporting.application.dto.SalesReportResponses.Summary;
import org.ticketbox.ticketing.reporting.application.port.SalesLedger;
import org.ticketbox.ticketing.reporting.web.ExchangeRateController;
import org.ticketbox.ticketing.reporting.web.SalesReportController;
import org.ticketbox.ticketing.web.GlobalExceptionHandler;
import org.ticketbox.ticketing.web.security.OrganizationAccess;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.MOCK,
        properties = {
            "spring.datasource.hikari.data-source-properties.socketTimeout=5",
            "split.token=ticketing-test-split-token-at-least-32-chars",
            "ticketbox.payments.service-token=ticketing-test-payment-token-at-least-32-chars",
            "ticketbox.notifications.service-token=ticketing-test-notification-token-at-least-32-chars",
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
class ExchangeRateControllerTest {
    @Autowired private org.springframework.context.ApplicationContext context;
    @Autowired @Qualifier("serviceClient") private RestClient serviceClient;
    @MockBean private PaymentRemoteClient payment;
    @MockBean private UserContactPort identity;

    private static final UUID ORG = UUID.randomUUID();

    @Test
    void ratesAreGuardedValidatedAndExportedAccordingToTheCaller() throws Exception {
        UUID admin = UUID.randomUUID(), eventsOnly = UUID.randomUUID(), financeOnly = UUID.randomUUID(),
                both = UUID.randomUUID(), neither = UUID.randomUUID();
        Map<UUID, String> grants = Map.of(eventsOnly, "[\"EVENTS\"]", financeOnly, "[\"FINANCE\"]",
                both, "[\"EVENTS\",\"FINANCE\"]", neither, "[\"CHECKIN\"]", admin, "[]");
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/internal/split/v1/platform-access", exchange -> {
            UUID account = UUID.fromString(exchange.getRequestHeaders().getFirst("Authorization").substring("Bearer ".length()));
            exchange.sendResponseHeaders(account.equals(admin) ? 204 : 403, -1);
            exchange.close();
        });
        server.createContext("/internal/split/v1/organization-access/", exchange -> {
            UUID account = UUID.fromString(exchange.getRequestHeaders().getFirst("Authorization").substring("Bearer ".length()));
            byte[] body = ("{\"accountId\":\"" + account + "\",\"organizationId\":\"" + ORG + "\",\"grants\":"
                    + grants.get(account) + "}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        try {
            MockMvc web = MockMvcBuilders.standaloneSetup(context.getBean(ExchangeRateController.class),
                            context.getBean(SalesReportController.class))
                    .addInterceptors(new OrganizationAccess(serviceClient, "http://127.0.0.1:" + server.getAddress().getPort()))
                    .setControllerAdvice(new GlobalExceptionHandler()).build();
            String admin_ = "/api/admin/exchange-rates/usd";
            String organizer = "/api/organizer/exchange-rate/usd";
            String export = "/api/organizer/sales/export?from=2026-12-01&to=2026-12-05&format=csv&currency=USD";

            // Only platform administrators read or set the rate.
            assertThat(status(web, as(get(admin_), neither))).isEqualTo(403);
            assertThat(status(web, json(as(post(admin_), neither), "{\"vndPerUsd\":25000,\"effectiveFrom\":\"2026-12-01\"}")))
                    .isEqualTo(403);
            assertThat(status(web, as(get(admin_), admin))).isEqualTo(200);

            // Organizers need EVENTS or FINANCE to read it.
            assertThat(status(web, as(get(organizer), neither))).isEqualTo(403);
            assertThat(status(web, as(get(organizer), eventsOnly))).isEqualTo(200);
            assertThat(status(web, as(get(organizer), financeOnly))).isEqualTo(200);

            // A USD export without a rate is refused, and needs FINANCE.
            var noRate = web.perform(as(get(export), both)).andReturn().getResponse();
            assertThat(noRate.getStatus()).isEqualTo(400);
            assertThat(noRate.getContentAsString(StandardCharsets.UTF_8)).contains("error.exchange-rate.missing");
            assertThat(status(web, as(get(export), eventsOnly))).isEqualTo(403);

            // Invalid input is a validation error, never a server error.
            for (String invalid : List.of("{\"vndPerUsd\":0,\"effectiveFrom\":\"2026-12-01\"}",
                    "{\"vndPerUsd\":25000.123,\"effectiveFrom\":\"2026-12-01\"}",
                    "{\"vndPerUsd\":25000}", "{}", "")) {
                var response = web.perform(json(as(post(admin_), admin), invalid)).andReturn().getResponse();
                assertThat(response.getStatus()).as(invalid).isEqualTo(400);
                assertThat(response.getContentAsString(StandardCharsets.UTF_8)).as(invalid)
                        .contains("error.exchange-rate.invalid");
            }

            // Trailing zeros are not extra precision.
            assertThat(status(web, json(as(post(admin_), admin), "{\"vndPerUsd\":25000.000,\"effectiveFrom\":\"2020-01-01\"}")))
                    .isEqualTo(200);
            var usd = web.perform(as(get(export), both)).andReturn().getResponse();
            assertThat(usd.getStatus()).isEqualTo(200);
            assertThat(usd.getHeader("Content-Disposition")).contains("-usd.csv");
        } finally {
            server.stop(0);
        }
    }

    private static String bodyOf(MockMvc web, MockHttpServletRequestBuilder request) throws Exception {
        return web.perform(request).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private static int status(MockMvc web, MockHttpServletRequestBuilder request) throws Exception {
        return web.perform(request).andReturn().getResponse().getStatus();
    }

    private static MockHttpServletRequestBuilder json(MockHttpServletRequestBuilder request, String body) {
        return request.contentType("application/json").content(body);
    }

    private static MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, UUID account) {
        return request.header("Authorization", "Bearer " + account).header("X-Organization-Id", ORG.toString())
                .principal(new UsernamePasswordAuthenticationToken(account.toString(), null, List.of()));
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
