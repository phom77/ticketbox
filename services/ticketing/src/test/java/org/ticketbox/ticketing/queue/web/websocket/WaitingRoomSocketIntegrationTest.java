package org.ticketbox.ticketing.queue.web.websocket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.ticketing.infrastructure.security.JwtService;
import org.ticketbox.ticketing.web.security.BuyerSessions;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/** The waiting room is a plain WebSocket, and heartbeats keep an idle one open. */
@Testcontainers
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "ticketbox.security.jwt.secret=waiting-room-fixture-secret-with-at-least-sixty-four-characters",
            "split.token=waiting-room-fixture-service-token-32-chars",
            "ticketbox.payments.service-token=waiting-room-payment-token-at-least-32-chars",
            "ticketbox.notifications.service-token=waiting-room-notification-token-32-chars",
            "spring.rabbitmq.listener.simple.auto-startup=false"
        })
class WaitingRoomSocketIntegrationTest {
    @Container
    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Container
    private static final GenericContainer<?> REDIS = new GenericContainer<>("redis:7-alpine").withExposedPorts(6379);

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.user", POSTGRES::getUsername);
        registry.add("spring.flyway.password", POSTGRES::getPassword);
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getFirstMappedPort());
    }

    @LocalServerPort private int port;
    @MockBean private JwtService jwt;
    @MockBean private BuyerSessions sessions;

    /** Runs the {@code @Scheduled} jobs. */
    @Autowired
    @Qualifier("messageBrokerTaskScheduler")
    private ThreadPoolTaskScheduler jobs;

    @Test
    void plainWebSocketReceivesHeartbeatsWhileScheduledJobsAreBusy() throws Exception {
        when(jwt.isTokenValid("fixture-token")).thenReturn(true);
        when(jwt.extractRole("fixture-token")).thenReturn("AUDIENCE");
        when(jwt.extractUserId("fixture-token")).thenReturn(UUID.randomUUID());
        BlockingQueue<String> frames = new LinkedBlockingQueue<>();
        var slowJobs = new CountDownLatch(1);
        for (int i = 0; i < jobs.getScheduledThreadPoolExecutor().getCorePoolSize(); i++) {
            jobs.execute(() -> {
                try {
                    slowJobs.await();
                } catch (InterruptedException stopped) {
                    Thread.currentThread().interrupt();
                }
            });
        }

        WebSocket socket = HttpClient.newHttpClient()
                .newWebSocketBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .buildAsync(URI.create("ws://localhost:" + port + "/ws"), new WebSocket.Listener() {
                    @Override
                    public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
                        frames.add(data.toString());
                        webSocket.request(1);
                        return null;
                    }
                })
                .get(10, TimeUnit.SECONDS);
        try {
            socket.sendText(
                    "CONNECT\naccept-version:1.2\nheart-beat:10000,10000\n"
                            + "Authorization:Bearer fixture-token\n\n\0",
                    true);

            assertThat(frames.poll(10, TimeUnit.SECONDS))
                    .startsWith("CONNECTED")
                    .contains("heart-beat:10000,10000");
            assertThat(frames.poll(25, TimeUnit.SECONDS)).isEqualTo("\n");
        } finally {
            socket.abort();
            slowJobs.countDown();
        }
    }
}
