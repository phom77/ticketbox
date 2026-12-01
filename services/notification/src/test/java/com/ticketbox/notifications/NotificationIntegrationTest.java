package com.ticketbox.notifications;

import static org.assertj.core.api.Assertions.*;
import static org.awaitility.Awaitility.await;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.ticketbox.notifications.application.DeliveryWorker;
import com.ticketbox.notifications.application.NotificationService;
import com.ticketbox.notifications.infrastructure.messaging.NotificationCommands;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;

import org.junit.jupiter.api.*;
import org.springframework.amqp.core.*;
import org.springframework.amqp.rabbit.core.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.RabbitMQContainer;
import org.testcontainers.junit.jupiter.*;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

@SpringBootTest(
        properties = {
            "ticketbox.i18n.notification-language=en",
            "notification.delivery-interval-ms=3600000",
            "management.health.mail.enabled=false",
            "spring.mail.host=localhost"
        })
@AutoConfigureMockMvc
@Testcontainers
@DirtiesContext
class NotificationIntegrationTest {
    static final String SECRET =
            "notification-test-fixture-secret-with-at-least-sixty-four-characters-not-production";

    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Container
    static final RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:3-management-alpine");

    static final AtomicInteger coreStatus = new AtomicInteger(200);
    static final HttpServer core = startCore();

    static HttpServer startCore() {
        try {
            var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            com.sun.net.httpserver.HttpHandler sessions = request -> {
                int status = request.getRequestHeaders().getFirst("Authorization") == null ? 401 : 204;
                request.sendResponseHeaders(status, -1);
                request.close();
            };
            server.createContext("/internal/split/v1/audience-session", sessions);
            server.createContext("/internal/split/v1/platform-access", sessions);
            com.sun.net.httpserver.HttpHandler contact = request -> {
                        int status =
                                "test-internal-token-with-at-least-32-characters"
                                                .equals(
                                                        request.getRequestHeaders()
                                                                .getFirst("X-Service-Token"))
                                        ? coreStatus.get()
                                        : 401;
                        boolean document = request.getRequestURI().getPath().endsWith("/document");
                        byte[] bytes =
                                (document
                                                ? "%PDF-1.4 test fixture"
                                                : "{\"email\":\"fixture@ticketbox.test\",\"fullName\":\"Fixture\"}")
                                        .getBytes(StandardCharsets.UTF_8);
                        request.getResponseHeaders()
                                .set(
                                        "Content-Type",
                                        document ? "application/pdf" : "application/json");
                        request.sendResponseHeaders(status, bytes.length);
                        request.getResponseBody().write(bytes);
                        request.close();
                    };
            server.createContext("/internal/notifications/", contact);
            server.createContext("/internal/split/users/", contact);
            server.start();
            return server;
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry p) {
        p.add("spring.datasource.url", postgres::getJdbcUrl);
        p.add("spring.datasource.username", postgres::getUsername);
        p.add("spring.datasource.password", postgres::getPassword);
        p.add("spring.rabbitmq.host", rabbit::getHost);
        p.add("spring.rabbitmq.port", rabbit::getAmqpPort);
        p.add("spring.rabbitmq.username", rabbit::getAdminUsername);
        p.add("spring.rabbitmq.password", rabbit::getAdminPassword);
        p.add("notification.jwt-secret", () -> SECRET);
        p.add("notification.core-url", () -> "http://127.0.0.1:" + core.getAddress().getPort());
        p.add("notification.identity-url", () -> "http://127.0.0.1:" + core.getAddress().getPort());
        p.add("notification.identity-token", () -> "test-internal-token-with-at-least-32-characters");
        p.add(
                "notification.service-token",
                () -> "test-internal-token-with-at-least-32-characters");
    }

    @Autowired NotificationService store;
    @Autowired com.ticketbox.notifications.application.port.NotificationRepository repository;
    @Autowired DeliveryWorker worker;
    @Autowired JdbcTemplate db;
    @Autowired RabbitTemplate broker;
    @Autowired RabbitAdmin admin;
    @Autowired ObjectMapper json;
    @Autowired MockMvc api;
    @MockBean JavaMailSender smtp;

    @BeforeEach
    void smtpFixture() {
        db.execute("TRUNCATE notification_audit, notifications, notification_inbox");
        coreStatus.set(200);
        when(smtp.createMimeMessage())
                .thenAnswer(i -> new MimeMessage(Session.getInstance(new Properties())));
    }

    @AfterAll
    static void stop(
            @Autowired
                    org.springframework.amqp.rabbit.listener.RabbitListenerEndpointRegistry
                            listeners,
            @Autowired
                    org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor
                            tasks) {
        listeners.stop();
        tasks.destroy();
        core.stop(0);
    }

    Map<String, Object> event(UUID id, UUID user) {
        UUID order = UUID.randomUUID();
        return Map.of(
                "schemaVersion",
                1,
                "eventType",
                "ticketing.order-confirmed",
                "eventId",
                id,
                "aggregateId",
                order,
                "userId",
                user,
                "occurredAt",
                Instant.now().toString(),
                "correlationId",
                id.toString(),
                "payload",
                Map.of("orderId", order, "amount", 250000, "concertTitle", "Fixture"));
    }

    void publish(Object value) throws Exception {
        var properties = new MessageProperties();
        properties.setContentType("application/json");
        properties.setDeliveryMode(MessageDeliveryMode.PERSISTENT);
        broker.send(
                "ticketbox.events",
                "notification.commands.v1",
                new Message(json.writeValueAsBytes(value), properties));
    }

    String jwt(UUID user, String role) {
        return Jwts.builder()
                .subject(user.toString())
                .claim("role", role)
                .expiration(Date.from(Instant.now().plusSeconds(300)))
                .signWith(Keys.hmacShaKeyFor(SECRET.getBytes(StandardCharsets.UTF_8)))
                .compact();
    }

    UUID email(UUID user) {
        return db.queryForObject(
                "SELECT id FROM notifications WHERE user_id=? AND channel='EMAIL'",
                UUID.class,
                user);
    }

    @Test
    void brokerReplayIsIdempotentAndCoreOutageRetainsEmail() throws Exception {
        UUID user = UUID.randomUUID(), id = UUID.randomUUID();
        var command = event(id, user);
        coreStatus.set(503);
        publish(command);
        publish(command);
        await().atMost(Duration.ofSeconds(15))
                .untilAsserted(
                        () ->
                                assertThat(
                                                db.queryForObject(
                                                        "SELECT count(*) FROM notifications WHERE"
                                                                + " user_id=?",
                                                        Integer.class,
                                                        user))
                                        .isEqualTo(2));
        assertThat(
                        db.queryForObject(
                                "SELECT count(*) FROM notification_inbox WHERE event_id=?",
                                Integer.class,
                                id))
                .isEqualTo(1);
        assertThat(
                        db.queryForList(
                                "SELECT subject FROM notifications WHERE user_id=?",
                                String.class,
                                user))
                .containsExactly(
                        "Your tickets for Fixture are ready", "Your tickets for Fixture are ready");
        assertThat(db.queryForList("SELECT body FROM notifications WHERE user_id=?", String.class, user))
                .allSatisfy(body -> assertThat(body).contains("250000 VND").doesNotContain(command.get("aggregateId").toString()));
        worker.deliver();
        assertThat(
                        db.queryForObject(
                                "SELECT status FROM notifications WHERE id=?",
                                String.class,
                                email(user)))
                .isEqualTo("PENDING");
        coreStatus.set(200);
        db.update("UPDATE notifications SET next_attempt_at=now() WHERE user_id=?", user);
        worker.deliver();
        assertThat(
                        db.queryForObject(
                                "SELECT status FROM notifications WHERE id=?",
                                String.class,
                                email(user)))
                .isEqualTo("SENT");
        var delivered = org.mockito.ArgumentCaptor.forClass(MimeMessage.class);
        verify(smtp, times(1)).send(delivered.capture());
        assertThat(delivered.getValue().getSubject())
                .isEqualTo("Your tickets for Fixture are ready");
        var parts = (MimeMultipart) delivered.getValue().getContent();
        assertThat(parts.getBodyPart(parts.getCount() - 1).getFileName())
                .isEqualTo("TicketBox-e-ticket.pdf");
    }

    @Test
    void brokerUsesOrderCodeForPaymentAndRefundMessages() throws Exception {
        UUID user = UUID.randomUUID();
        for (String type : List.of("ticketing.order-confirmed", "ticketing.order-refunded")) {
            var command = new HashMap<>(event(UUID.randomUUID(), user));
            Object orderId = command.get("aggregateId");
            command.put("eventType", type);
            command.put("payload", Map.of("orderId", orderId, "amount", 250000,
                    "concertTitle", "Fixture", "orderReference", "DH-10000017"));
            publish(command);

            await().atMost(Duration.ofSeconds(15)).untilAsserted(() ->
                    assertThat(db.queryForList("SELECT body FROM notifications WHERE reference_id=?", String.class, orderId))
                            .hasSize(2)
                            .allSatisfy(body -> assertThat(body).contains("DH-10000017", "250000 VND")
                                    .doesNotContain(orderId.toString())));
        }
    }

    @Test
    void transferCommandsCreateAppAndEmailMessagesForBothPeopleInEachRole() throws Exception {
        UUID sender = UUID.randomUUID(), recipient = UUID.randomUUID(), transfer = UUID.randomUUID();
        for (String change : List.of("offered", "accepted", "declined", "cancelled", "expired")) {
            for (String role : List.of("SENDER", "RECIPIENT")) {
                UUID user = role.equals("SENDER") ? sender : recipient;
                var command = new HashMap<String, Object>(event(UUID.randomUUID(), user));
                command.put("eventType", "ticketing.ticket-transfer-" + change);
                command.put("aggregateId", transfer);
                command.put("payload", Map.of("transferId", transfer, "ticketId", UUID.randomUUID(),
                        "concertId", UUID.randomUUID(), "concertTitle", "Fixture", "eventDate", "2026-12-31T13:00:00Z",
                        "otherPartyName", "Fran Friend", "role", role));
                publish(command);
            }
        }
        await().atMost(Duration.ofSeconds(15)).untilAsserted(() -> {
            assertThat(db.queryForObject("SELECT count(*) FROM notifications WHERE user_id IN (?,?)", Integer.class,
                    sender, recipient)).isEqualTo(20);
            assertThat(db.queryForList("SELECT DISTINCT event_type FROM notifications WHERE user_id IN (?,?)",
                    String.class, sender, recipient)).containsExactlyInAnyOrder("TICKET_TRANSFER_OFFERED",
                    "TICKET_TRANSFER_ACCEPTED", "TICKET_TRANSFER_DECLINED", "TICKET_TRANSFER_CANCELLED",
                    "TICKET_TRANSFER_EXPIRED");
        });
        assertThat(db.queryForObject("SELECT subject FROM notifications WHERE user_id=? AND channel='APP'"
                + " AND event_type='TICKET_TRANSFER_OFFERED'", String.class, recipient))
                .isEqualTo("Fran Friend offered you a ticket for Fixture");
        assertThat(db.queryForObject("SELECT body FROM notifications WHERE user_id=? AND channel='EMAIL'"
                + " AND event_type='TICKET_TRANSFER_ACCEPTED'", String.class, sender))
                .contains("Fran Friend accepted your ticket for Fixture");
    }

    @Test
    void refundRequestCommandsCreateAppAndEmailMessagesWithTheOrganizerNote() throws Exception {
        UUID buyer = UUID.randomUUID(), request = UUID.randomUUID();
        for (String change : List.of("received", "approved", "rejected")) {
            var command = new HashMap<String, Object>(event(UUID.randomUUID(), buyer));
            command.put("eventType", "ticketing.refund-request-" + change);
            command.put("aggregateId", request);
            var payload = new HashMap<String, Object>(Map.of("refundRequestId", request, "orderId", UUID.randomUUID(),
                    "concertId", UUID.randomUUID(), "concertTitle", "Fixture", "orderReference", "DH-10000017"));
            if (change.equals("rejected")) payload.put("note", "Outside the refund policy");
            command.put("payload", payload);
            publish(command);
        }
        await().atMost(Duration.ofSeconds(15)).untilAsserted(() -> {
            assertThat(db.queryForObject("SELECT count(*) FROM notifications WHERE user_id=?", Integer.class, buyer)).isEqualTo(6);
            assertThat(db.queryForList("SELECT DISTINCT event_type FROM notifications WHERE user_id=?", String.class, buyer))
                    .containsExactlyInAnyOrder("REFUND_REQUEST_RECEIVED", "REFUND_REQUEST_APPROVED", "REFUND_REQUEST_REJECTED");
        });
        assertThat(db.queryForObject("SELECT body FROM notifications WHERE user_id=? AND channel='EMAIL'"
                + " AND event_type='REFUND_REQUEST_REJECTED'", String.class, buyer))
                .contains("Fixture", "DH-10000017", "Outside the refund policy");
    }

    @Test
    void existingTemplatedOrderBodiesAreCleanedOnReadAndRetry() throws Exception {
        UUID user = UUID.randomUUID(), order = UUID.randomUUID(), staff = UUID.randomUUID();
        String payment = "Order " + order + " was paid successfully. Total: 250000 VND. Open My Tickets to view your tickets and QR codes.";
        String refund = "TicketBox đã ghi nhận khoản hoàn 250000 VND cho đơn " + order
                + ". Mở lịch sử đơn hàng để xem trạng thái mới nhất.";
        String unrelated = "Existing reminder for " + order;
        UUID app = UUID.randomUUID(), mail = UUID.randomUUID(), reminder = UUID.randomUUID();
        db.update("""
                INSERT INTO notifications(id,user_id,channel,event_type,body,status,reference_id)
                VALUES (?,?,'APP','ORDER_REFUNDED',?,'SENT',?),
                       (?,?,'EMAIL','PAYMENT_SUCCEEDED',?,'FAILED',?),
                       (?,?,'APP','CONCERT_REMINDER',?,'SENT',?)
                """, app, user, refund, order, mail, user, payment, order, reminder, user, unrelated, order);

        api.perform(patch("/api/notifications/" + app + "/read")
                        .header("Authorization", "Bearer " + jwt(user, "AUDIENCE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.body", org.hamcrest.Matchers.allOf(
                        org.hamcrest.Matchers.containsString("250000 VND"),
                        org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(order.toString())))));
        api.perform(get("/api/notifications").header("Authorization", "Bearer " + jwt(user, "AUDIENCE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[*].body", org.hamcrest.Matchers.hasItem(unrelated)));
        api.perform(post("/api/admin/notifications/" + mail + "/retry")
                        .header("Authorization", "Bearer " + jwt(staff, "ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.body", org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(order.toString()))));
        var retry = repository.claim();
        assertThat(retry.body()).contains("250000 VND").doesNotContain(order.toString());
        assertThat(retry.order()).isEqualTo(order);
        assertThat(db.queryForObject("SELECT body FROM notifications WHERE id=?", String.class, mail)).isEqualTo(payment);
    }

    @Test
    void adminListFiltersByStatusChannelTypeAndReferenceAndShowsDeliveryDetails() throws Exception {
        UUID user = UUID.randomUUID(), admin = UUID.randomUUID(), reference = UUID.randomUUID();
        UUID mail = UUID.randomUUID(), app = UUID.randomUUID();
        db.update("""
                INSERT INTO notifications(id,user_id,channel,event_type,body,status,reference_id,attempts,last_error)
                VALUES (?,?,'EMAIL','PAYMENT_SUCCEEDED','paid','FAILED',?,3,'SMTP refused'),
                       (?,?,'APP','ORDER_REFUNDED','refunded','SENT',?,0,NULL)
                """, mail, user, reference, app, user, reference);
        String token = "Bearer " + jwt(admin, "ADMIN");

        api.perform(get("/api/admin/notifications").param("referenceId", reference.toString()).header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalElements").value(2));
        api.perform(get("/api/admin/notifications").param("referenceId", reference.toString()).param("status", "failed")
                        .param("channel", "email").param("type", "payment_succeeded").header("Authorization", token))
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.content[0].id").value(mail.toString()))
                .andExpect(jsonPath("$.data.content[0].channel").value("EMAIL"))
                .andExpect(jsonPath("$.data.content[0].attempts").value(3))
                .andExpect(jsonPath("$.data.content[0].lastError").value("SMTP refused"))
                .andExpect(jsonPath("$.data.content[0].referenceId").value(reference.toString()));
        api.perform(get("/api/admin/notifications").param("referenceId", reference.toString()).param("channel", "APP")
                        .param("status", "FAILED").header("Authorization", token))
                .andExpect(jsonPath("$.data.totalElements").value(0));
        api.perform(get("/api/notifications").header("Authorization", "Bearer " + jwt(user, "AUDIENCE")))
                .andExpect(jsonPath("$.data.content[*].lastError").doesNotExist())
                .andExpect(jsonPath("$.data.content[*].attempts").doesNotExist());
    }

    @Test
    void ownershipRoleAndAuditedRetryCannotResendSentEmail() throws Exception {
        UUID user = UUID.randomUUID(), other = UUID.randomUUID(), operator = UUID.randomUUID();
        store.accept(NotificationCommands.decode(json.valueToTree(event(UUID.randomUUID(), user))));
        UUID id = email(user);
        api.perform(get("/api/notifications").header("Accept-Language", "en"))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("Content-Language", "en"))
                .andExpect(jsonPath("$.message").value("Please sign in to continue"));
        api.perform(
                        get("/api/admin/notifications")
                                .header("Authorization", "Bearer " + jwt(user, "AUDIENCE")))
                .andExpect(status().isForbidden());
        api.perform(
                        patch("/api/notifications/" + id + "/read")
                                .header("Authorization", "Bearer " + jwt(other, "AUDIENCE")))
                .andExpect(status().isNotFound());
        api.perform(
                        patch("/api/notifications/" + id + "/read")
                                .header("Authorization", "Bearer " + jwt(user, "AUDIENCE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.read").value(true));
        db.update("UPDATE notifications SET status='FAILED',attempts=5 WHERE id=?", id);
        String actionId = UUID.randomUUID().toString();
        api.perform(
                        post("/api/admin/notifications/" + id + "/retry")
                                .header("Idempotency-Key", actionId)
                                .header("Authorization", "Bearer " + jwt(operator, "ADMIN")))
                .andExpect(status().isOk());
        api.perform(post("/api/admin/notifications/" + id + "/retry").header("Idempotency-Key", actionId)
                        .header("Authorization", "Bearer " + jwt(operator, "ADMIN")))
                .andExpect(status().isOk());
        assertThat(
                        db.queryForObject(
                                "SELECT count(*) FROM notification_audit WHERE notification_id=?"
                                        + " AND actor_id=?",
                                Integer.class,
                                id,
                                operator))
                .isEqualTo(1);
        db.update("UPDATE notifications SET status='SENT' WHERE id=?", id);
        api.perform(
                        post("/api/admin/notifications/" + id + "/retry")
                                .header("Authorization", "Bearer " + jwt(operator, "ADMIN")))
                .andExpect(status().isConflict());
    }

    @Test
    void expiredDeliveryLeaseFencesOldOwner() {
        UUID user = UUID.randomUUID();
        store.accept(NotificationCommands.decode(json.valueToTree(event(UUID.randomUUID(), user))));
        var first = repository.claim();
        assertThat(first).isNotNull();
        db.update(
                "UPDATE notifications SET delivery_lease_until=now()-interval '1 second' WHERE"
                        + " id=?",
                first.id());
        var second = repository.claim();
        assertThat(second.id()).isEqualTo(first.id());
        assertThat(second.owner()).isNotEqualTo(first.owner());
        repository.sent(first);
        assertThat(
                        db.queryForObject(
                                "SELECT status FROM notifications WHERE id=?",
                                String.class,
                                first.id()))
                .isEqualTo("PENDING");
        repository.sent(second);
        assertThat(
                        db.queryForObject(
                                "SELECT status FROM notifications WHERE id=?",
                                String.class,
                                first.id()))
                .isEqualTo("SENT");
    }

    @Test
    void unsupportedSchemaGoesToDeadLetterQueue() throws Exception {
        admin.purgeQueue("notification.commands.v1.dlq", false);
        publish(Map.of("schemaVersion", 99));
        var invalidDate = new HashMap<>(event(UUID.randomUUID(), UUID.randomUUID()));
        invalidDate.put("occurredAt", "not-a-date");
        publish(invalidDate);
        await().atMost(Duration.ofSeconds(15))
                .untilAsserted(
                        () ->
                                assertThat(
                                                (Integer)
                                                        admin.getQueueProperties(
                                                                        "notification.commands.v1.dlq")
                                                                .get("QUEUE_MESSAGE_COUNT"))
                                        .isEqualTo(2));
    }

    @Test
    void businessSettingsAreAdminOnlyValidatedAndStatusCarriesNoSecrets() throws Exception {
        UUID operator = UUID.randomUUID();
        String url = "/api/admin/business-settings/notification";
        api.perform(get(url)).andExpect(status().isUnauthorized());
        for (String role : new String[] {"AUDIENCE", "ORGANIZER"}) {
            api.perform(get(url).header("Authorization", "Bearer " + jwt(UUID.randomUUID(), role)))
                    .andExpect(status().isForbidden());
        }
        String admin = "Bearer " + jwt(operator, "ADMIN");
        api.perform(get(url).header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data[?(@.key=='email.senderAddress')].default").value("noreply@ticketbox.vn"));
        api.perform(put(url + "/email.senderAddress").header("Authorization", admin)
                        .contentType("application/json").content("{\"value\":\"tickets@example.test\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.value").value("tickets@example.test"))
                .andExpect(jsonPath("$.data.updatedBy").value(operator.toString()));
        api.perform(put(url + "/email.senderAddress").header("Authorization", admin)
                        .contentType("application/json").content("{\"value\":\"not-an-email\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details.field").value("email.senderAddress"));
        api.perform(put(url + "/email.senderAddress").header("Authorization", "Bearer " + jwt(UUID.randomUUID(), "ORGANIZER"))
                        .contentType("application/json").content("{\"value\":\"x@example.test\"}"))
                .andExpect(status().isForbidden());
        var body = api.perform(get("/api/admin/system-status/notification").header("Authorization", admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.checks[?(@.code=='EMAIL_DELIVERY')].state").value("OK"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain(SECRET).doesNotContain("MAIL_HOST").doesNotContain("jdbc:").doesNotContain("amqp");
    }
}
