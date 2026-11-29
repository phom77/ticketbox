package org.ticketbox.identity.organization;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.identity.IdentityApplication;
import org.ticketbox.identity.organization.application.port.OrganizationImageStorage;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import javax.imageio.ImageIO;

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
    @MockBean private OrganizationImageStorage images;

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

    @Test
    void concurrentFirstChecksStartASingleSession() throws Exception {
        UUID org = organization();
        var admin = account("ADMIN");
        var pool = Executors.newFixedThreadPool(12);
        try {
            List<Callable<Integer>> checks = new ArrayList<>();
            for (int i = 0; i < 12; i++) {
                checks.add(() -> mvc.perform(get(ACCESS, org).header("X-Service-Token", SERVICE_TOKEN)
                        .header("Authorization", admin.token())).andReturn().getResponse().getStatus());
            }
            for (var result : pool.invokeAll(checks)) assertThat(result.get()).isEqualTo(200);
        } finally {
            pool.shutdownNow();
        }
        assertThat(sessions(org, admin.id())).isEqualTo(1);
    }

    @Test
    void anAdminEditsTheProfileAsSupportWithPrefixedAuditsWhileOutsidersStillSeeNotFound() throws Exception {
        UUID org = organization();
        var admin = account("ADMIN");
        mvc.perform(get("/api/organizations/{id}/profile", org).header("Authorization", admin.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.canEditProfile").value(true))
                .andExpect(jsonPath("$.data.canEditStatementDetails").value(true));
        mvc.perform(put("/api/organizations/{id}/profile", org).header("Authorization", admin.token())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of(
                                "contactEmail", "desk@example.test", "reportingTimezone", "Asia/Bangkok",
                                "version", 0))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.version").value(1));
        mvc.perform(put("/api/organizations/{id}/profile/statement-details", org).header("Authorization", admin.token())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(Map.of(
                                "legalName", "Example Co., Ltd", "version", 1))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.version").value(2));
        when(images.uploadLogo(any(), any())).thenReturn(new OrganizationImageStorage.StoredImage(
                "https://res.cloudinary.com/demo/image/upload/v1/support.png", "ticketbox/organization-logos/support"));
        mvc.perform(multipart(HttpMethod.PUT, "/api/organizations/{id}/profile/logo", org)
                        .file(new MockMultipartFile("file", "logo.png", "image/png", png(128)))
                        .param("version", "2").header("Authorization", admin.token()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.version").value(3));
        mvc.perform(delete("/api/organizations/{id}/profile/logo", org).param("version", "3")
                .header("Authorization", admin.token())).andExpect(status().isOk());
        assertThat(jdbc.queryForList("SELECT action FROM organization_audit WHERE organization_id=? AND actor_id=?"
                + " ORDER BY id", String.class, org, admin.id())).containsExactly("SUPPORT_PROFILE_UPDATED",
                "SUPPORT_STATEMENT_DETAILS_UPDATED", "SUPPORT_LOGO_REPLACED", "SUPPORT_LOGO_REMOVED");

        var outsider = account("ORGANIZER");
        mvc.perform(get("/api/organizations/{id}/profile", org).header("Authorization", outsider.token()))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/organizations/{id}/profile", UUID.randomUUID()).header("Authorization", admin.token()))
                .andExpect(status().isNotFound());
        jdbc.update("UPDATE users SET role = 'ORGANIZER' WHERE id = ?", admin.id());
        mvc.perform(get("/api/organizations/{id}/profile", org).header("Authorization", admin.token()))
                .andExpect(status().isNotFound());
    }

    private static byte[] png(int side) throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(side, side, BufferedImage.TYPE_INT_RGB), "png", out);
        return out.toByteArray();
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
