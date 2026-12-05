package org.ticketbox.identity.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;
import org.springframework.core.PriorityOrdered;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.identity.IdentityApplication;
import org.ticketbox.identity.auth.application.port.SignInRecorder;

import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

/** The sign-in write must never need a second connection while the login holds one. */
@Testcontainers
@SpringBootTest(classes = IdentityApplication.class)
@AutoConfigureMockMvc
@org.springframework.context.annotation.Import(SignInTransactionIntegrationTest.Probe.class)
class SignInTransactionIntegrationTest {
    @Container
    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.user", POSTGRES::getUsername);
        registry.add("spring.flyway.password", POSTGRES::getPassword);
        registry.add("ticketbox.security.jwt.secret",
                () -> "identity-integration-fixture-secret-at-least-sixty-four-characters");
        registry.add("split.token", () -> "identity-integration-fixture-service-token");
        registry.add("ticketbox.reset.key", () -> "identity-test-only-reset-key-with-adequate-length");
        registry.add("spring.datasource.hikari.maximum-pool-size", () -> "1");
        registry.add("spring.datasource.hikari.connection-timeout", () -> "3000");
    }

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;

    private static final AtomicBoolean TRANSACTION_ACTIVE = new AtomicBoolean(true);
    private static final AtomicBoolean RECORDED = new AtomicBoolean(false);

    /** Wraps the (already proxied) recorder to note whether a transaction was active when the login called it. */
    @TestConfiguration
    static class Probe {
        @Bean
        static BeanPostProcessor signInProbe() {
            class LastProbe implements BeanPostProcessor, PriorityOrdered {
                @Override
                public Object postProcessAfterInitialization(Object bean, String name) {
                    if (!(bean instanceof SignInRecorder recorder)) return bean;
                    return (SignInRecorder) account -> {
                        TRANSACTION_ACTIVE.set(TransactionSynchronizationManager.isActualTransactionActive());
                        RECORDED.set(true);
                        recorder.record(account);
                    };
                }

                @Override
                public int getOrder() {
                    return Ordered.LOWEST_PRECEDENCE;
                }
            }
            return new LastProbe();
        }
    }

    @Test
    void loginSucceedsWithASingleConnectionAndRecordsOutsideAnyTransaction() throws Exception {
        long started = System.nanoTime();
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", "admin@ticketbox.com",
                                "password", "password123"))))
                .andExpect(status().isOk());

        assertThat(RECORDED).isTrue();
        assertThat(TRANSACTION_ACTIVE).isFalse();
        assertThat((System.nanoTime() - started) / 1_000_000).isLessThan(2500);
        assertThat(jdbc.queryForObject("SELECT last_sign_in_at FROM users WHERE email = 'admin@ticketbox.com'",
                java.time.OffsetDateTime.class)).isNotNull();
    }
}
