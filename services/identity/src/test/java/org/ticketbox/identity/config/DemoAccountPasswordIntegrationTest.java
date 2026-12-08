package org.ticketbox.identity.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.identity.account.application.DemoAccountPasswords;

import java.util.List;
import java.util.Map;

@Testcontainers
@SpringBootTest(properties = {
        "ticketbox.security.jwt.secret=demo-password-fixture-secret-with-at-least-sixty-four-characters",
        "split.token=demo-password-fixture-service-token-32-chars",
        "ticketbox.demo-accounts.password=replaced-demo-fixture"
})
@AutoConfigureMockMvc
class DemoAccountPasswordIntegrationTest {
    private static final String DOCUMENTED = "password123";
    private static final String REPLACEMENT = "replaced-demo-fixture";

    @Container
    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.user", POSTGRES::getUsername);
        registry.add("spring.flyway.password", POSTGRES::getPassword);
    }

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private DemoAccountPasswords accounts;

    @Test
    void everySeededAccountAcceptsOnlyTheSuppliedPassword() throws Exception {
        List<String> seeded = jdbc.queryForList(
                "SELECT email FROM users WHERE id::text LIKE '00000000-0000-0000-0000-0000000000%'", String.class);
        assertThat(seeded).hasSize(8);
        for (String email : seeded) {
            assertThat(login(email, REPLACEMENT)).as(email).isEqualTo(200);
            assertThat(login(email, DOCUMENTED)).as(email).isEqualTo(401);
        }
    }

    @Test
    void repeatingTheReplacementLeavesStoredHashesAlone() {
        String hashes = "SELECT string_agg(password_hash, ',' ORDER BY id) FROM users";
        String before = jdbc.queryForObject(hashes, String.class);

        accounts.replace(REPLACEMENT);

        assertThat(jdbc.queryForObject(hashes, String.class)).isEqualTo(before);
    }

    @Test
    void absentPasswordChangesNothingAndAShortOneStopsStartup() {
        DemoAccountPasswords untouched = mock(DemoAccountPasswords.class);
        var runner = new ApplicationContextRunner()
                .withUserConfiguration(DemoAccountPasswordConfig.class)
                .withBean(DemoAccountPasswords.class, () -> untouched);

        runner.run(context -> assertThat(context).hasNotFailed());
        runner.withPropertyValues("ticketbox.demo-accounts.password=short")
                .run(context -> assertThat(context).getFailure()
                        .hasRootCauseMessage("DEMO_ACCOUNTS_PASSWORD must have at least 8 characters"));

        verifyNoInteractions(untouched);
    }

    private int login(String email, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("email", email, "password", password))))
                .andReturn().getResponse().getStatus();
    }
}
