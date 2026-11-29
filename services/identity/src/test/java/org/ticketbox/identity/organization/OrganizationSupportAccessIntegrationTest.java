package org.ticketbox.identity.organization;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.identity.IdentityApplication;

import java.util.Map;
import java.util.UUID;

@Testcontainers
@SpringBootTest(classes = IdentityApplication.class)
@AutoConfigureMockMvc
class OrganizationSupportAccessIntegrationTest {
    private static final String SERVICE_TOKEN = "identity-integration-fixture-service-token";
    private static final String ACCESS = "/internal/split/v1/organization-access/{id}";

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
        registry.add("split.token", () -> SERVICE_TOKEN);
    }

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void anAdminWithoutMembershipGetsEveryGrantAsSupportAndASessionIsRecorded() throws Exception {
        UUID org = organization();
        var admin = account("ADMIN");
        mvc.perform(get(ACCESS, org).header("X-Service-Token", SERVICE_TOKEN).header("Authorization", admin.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.support").value(true))
                .andExpect(jsonPath("$.grants.length()").value(4))
                .andExpect(jsonPath("$.accountId").value(admin.id().toString()));
        assertThat(sessions(org, admin.id())).isEqualTo(1);
    }

    @Test
    void anAdminWhoIsAMemberKeepsMemberGrantsWithoutSupport() throws Exception {
        UUID org = organization();
        var admin = account("ADMIN");
        jdbc.update("INSERT INTO organization_members(organization_id,account_id,grants) VALUES (?,?,ARRAY['EVENTS'])",
                org, admin.id());
        mvc.perform(get(ACCESS, org).header("X-Service-Token", SERVICE_TOKEN).header("Authorization", admin.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.support").doesNotExist())
                .andExpect(jsonPath("$.grants.length()").value(1));
        assertThat(sessions(org, admin.id())).isZero();
    }

    @Test
    void unknownOrganizationsAndOtherRolesAreDenied() throws Exception {
        UUID org = organization();
        var admin = account("ADMIN");
        mvc.perform(get(ACCESS, UUID.randomUUID()).header("X-Service-Token", SERVICE_TOKEN)
                .header("Authorization", admin.token())).andExpect(status().isForbidden());
        for (String role : new String[] {"ORGANIZER", "STAFF"}) {
            mvc.perform(get(ACCESS, org).header("X-Service-Token", SERVICE_TOKEN)
                    .header("Authorization", account(role).token())).andExpect(status().isForbidden());
        }
    }

    @Test
    void removingTheAdminRoleDeniesTheNextCheck() throws Exception {
        UUID org = organization();
        var admin = account("ADMIN");
        mvc.perform(get(ACCESS, org).header("X-Service-Token", SERVICE_TOKEN).header("Authorization", admin.token()))
                .andExpect(status().isOk());
        jdbc.update("UPDATE users SET role = 'ORGANIZER' WHERE id = ?", admin.id());
        mvc.perform(get(ACCESS, org).header("X-Service-Token", SERVICE_TOKEN).header("Authorization", admin.token()))
                .andExpect(status().isForbidden());
    }

    @Test
    void sessionsAreExtendedOnlyAfterTheThrottleAndRestartAfterIdleTime() throws Exception {
        UUID org = organization();
        var admin = account("ADMIN");
        var check = get(ACCESS, org).header("X-Service-Token", SERVICE_TOKEN).header("Authorization", admin.token());
        mvc.perform(check).andExpect(status().isOk());
        mvc.perform(check).andExpect(status().isOk());
        assertThat(sessions(org, admin.id())).isEqualTo(1);
        var seenAt = jdbc.queryForObject("SELECT last_seen_at FROM organization_support_sessions WHERE organization_id=?",
                java.time.OffsetDateTime.class, org);

        jdbc.update("UPDATE organization_support_sessions SET last_seen_at = now() - interval '10 minutes' WHERE organization_id=?", org);
        mvc.perform(check).andExpect(status().isOk());
        assertThat(sessions(org, admin.id())).isEqualTo(1);
        var extended = jdbc.queryForObject("SELECT last_seen_at FROM organization_support_sessions WHERE organization_id=?",
                java.time.OffsetDateTime.class, org);
        assertThat(extended).isAfter(seenAt.minusMinutes(1));

        jdbc.update("UPDATE organization_support_sessions SET last_seen_at = now() - interval '31 minutes' WHERE organization_id=?", org);
        mvc.perform(check).andExpect(status().isOk());
        assertThat(sessions(org, admin.id())).isEqualTo(2);
    }

    @Test
    void anAdminInvitingAsSupportIsAuditedWithThePrefixAndTheSessionListRequiresAdmin() throws Exception {
        UUID org = organization();
        var admin = account("ADMIN");
        var target = account("ORGANIZER");
        mvc.perform(post("/api/organizations/{id}/invitations", org).header("Authorization", admin.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("accountId", target.id(), "grants", new String[] {"EVENTS"}))))
                .andExpect(status().isCreated());
        assertThat(jdbc.queryForObject("SELECT action FROM organization_audit WHERE organization_id=? AND actor_id=?",
                String.class, org, admin.id())).isEqualTo("SUPPORT_INVITED");

        mvc.perform(get(ACCESS, org).header("X-Service-Token", SERVICE_TOKEN).header("Authorization", admin.token()))
                .andExpect(status().isOk());
        mvc.perform(get("/api/admin/organizations/{id}/support-sessions", org).header("Authorization", admin.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].adminEmail").exists());
        mvc.perform(get("/api/admin/organizations/{id}/support-sessions", org).header("Authorization", target.token()))
                .andExpect(status().isForbidden());
    }

    @Test
    void anAdminSeesEveryOrganizationInTheirListMarkedAsSupport() throws Exception {
        UUID org = organization();
        var admin = account("ADMIN");
        mvc.perform(get("/api/organizations").header("Authorization", admin.token()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='" + org + "')].support").value(true))
                .andExpect(jsonPath("$.data[?(@.id=='" + org + "')].grants.length()").value(4));
        mvc.perform(get("/api/organizations").header("Authorization", account("ORGANIZER").token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(0));
    }

    private int sessions(UUID org, UUID admin) {
        return jdbc.queryForObject("SELECT count(*) FROM organization_support_sessions WHERE organization_id=? AND admin_id=?",
                Integer.class, org, admin);
    }

    private UUID organization() {
        UUID id = UUID.randomUUID();
        var owner = account("ORGANIZER");
        jdbc.update("INSERT INTO organizations(id,name,initial_manager_id) VALUES (?,?,?)", id, "Support org " + id, owner.id());
        return id;
    }

    private record Account(UUID id, String token) {}

    private Account account(String role) throws RuntimeException {
        String email = "support-" + UUID.randomUUID() + "@example.test";
        jdbc.update("""
                INSERT INTO users (id, email, full_name, password_hash, role, is_active, created_at, updated_at)
                SELECT gen_random_uuid(), ?, 'Support fixture', password_hash, ?, true, now(), now()
                FROM users WHERE email = 'organizer@ticketbox.com'
                """, email, role);
        UUID id = jdbc.queryForObject("SELECT id FROM users WHERE email = ?", UUID.class, email);
        try {
            var response = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(Map.of("email", email, "password", "password123"))))
                    .andExpect(status().isOk()).andReturn().getResponse();
            return new Account(id, "Bearer " + json.readTree(response.getContentAsString()).path("data")
                    .path("accessToken").asText());
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }
}
