package org.ticketbox.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.builder.SpringApplicationBuilder;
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

import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

@Testcontainers
@SpringBootTest(classes = IdentityApplication.class)
@AutoConfigureMockMvc
class IdentityIntegrationTest {
    private static final String JWT_SECRET =
            "identity-integration-fixture-secret-at-least-sixty-four-characters";
    private static final String SERVICE_TOKEN = "identity-integration-fixture-service-token";

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.user", POSTGRES::getUsername);
        registry.add("spring.flyway.password", POSTGRES::getPassword);
        registry.add("ticketbox.security.jwt.secret", () -> JWT_SECRET);
        registry.add("split.token", () -> SERVICE_TOKEN);
        registry.add("ticketbox.reset.key", () -> "identity-test-only-reset-key-with-adequate-length");
    }

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void privatePartnerIntakeProvisionsAnOrganizerWhoCanActivateOnce() throws Exception {
        String admin = login("admin@ticketbox.com");
        var invitation = mvc.perform(post("/api/admin/organizations/applications/link").header("Authorization", admin))
                .andExpect(status().isCreated()).andReturn().getResponse();
        String entry = json.readTree(invitation.getContentAsString()).at("/data/token").asText();
        String email = "onboarding-" + UUID.randomUUID() + "@example.test";
        mvc.perform(post("/api/auth/organizer/application").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("token", entry, "organizationName",
                                "Partner " + UUID.randomUUID(), "managerName", "Event Manager", "email", email,
                                "firstEvent", "An evening concert"))))
                .andExpect(status().isAccepted());
        var applications = mvc.perform(get("/api/admin/organizations/applications").header("Authorization", admin))
                .andExpect(status().isOk()).andReturn().getResponse();
        var app = json.readTree(applications.getContentAsString()).at("/data");
        var matching = java.util.stream.StreamSupport.stream(app.spliterator(), false)
                .filter(candidate -> candidate.path("email").asText().equals(email)).findFirst().orElseThrow();
        mvc.perform(post("/api/admin/organizations/applications/{id}/approve", matching.path("id").asText())
                        .header("Authorization", admin))
                .andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT is_active FROM users WHERE email=?", Boolean.class, email)).isFalse();

        var delivery = mvc.perform(post("/internal/split/organization-links/claim").header("X-Service-Token", SERVICE_TOKEN))
                .andExpect(status().isOk()).andReturn().getResponse();
        String token = json.readTree(delivery.getContentAsString()).path("token").asText();
        String activation = json.writeValueAsString(java.util.Map.of("token", token, "password", "password123"));
        mvc.perform(post("/api/auth/organizer/activate").contentType(MediaType.APPLICATION_JSON).content(activation))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/auth/organizer/activate").contentType(MediaType.APPLICATION_JSON).content(activation))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/organizations").header("Authorization", login(email)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.length()").value(1));
    }

    @Test
    void migratesLegacyBuyerOrganizationAccessWithoutConvertingTheBuyer() throws Exception {
        String admin = login("admin@ticketbox.com");
        UUID organization = UUID.randomUUID();
        UUID buyer = accountId("audience@ticketbox.com");
        jdbc.update("INSERT INTO organizations(id,name,initial_manager_id) VALUES (?,'Legacy partner',?)",
                organization, buyer);
        jdbc.update("INSERT INTO organization_members(organization_id,account_id,grants) VALUES (?,?,ARRAY['EVENTS'])",
                organization, buyer);
        String email = "legacy-work-" + UUID.randomUUID() + "@example.test";
        mvc.perform(post("/api/admin/organizations/{id}/members/{id2}/migration", organization, buyer)
                        .header("Authorization", admin).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("email", email))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.outcome").value("QUEUED"));
        var mail = mvc.perform(post("/internal/split/organization-links/claim").header("X-Service-Token", SERVICE_TOKEN))
                .andExpect(status().isOk()).andReturn().getResponse();
        var link = json.readTree(mail.getContentAsString());
        assertThat(link.path("email").asText()).isEqualTo(email);
        mvc.perform(post("/api/auth/organizer/activate").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("token", link.path("token").asText(),
                                "name", "Work account", "password", "password123"))))
                .andExpect(status().isNoContent());
        assertThat(accountId(email)).isNotEqualTo(buyer);
        mvc.perform(get("/api/auth/me").header("Authorization", login("audience@ticketbox.com")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.role").value("AUDIENCE"));
        mvc.perform(get("/api/organizations").header("Authorization", login("audience@ticketbox.com")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/organizations").header("Authorization", login(email)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data[0].grants[0]").value("EVENTS"));
    }

    @Test
    void seededAccountCanLogInAndJwtKeepsAllClaims() throws Exception {
        var response =
                mvc.perform(
                                post("/api/auth/login")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                """
{"email":"admin@ticketbox.com","password":"password123"}
"""))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse();
        String jwt =
                json.readTree(response.getContentAsString())
                        .path("data")
                        .path("accessToken")
                        .asText();
        var claims =
                Jwts.parser()
                        .verifyWith(Keys.hmacShaKeyFor(JWT_SECRET.getBytes(StandardCharsets.UTF_8)))
                        .build()
                        .parseSignedClaims(jwt)
                        .getPayload();
        assertThat(claims.getSubject())
                .isEqualTo(
                        jdbc.queryForObject(
                                        "SELECT id FROM users WHERE email = 'admin@ticketbox.com'",
                                        UUID.class)
                                .toString());
        assertThat(claims.get("email")).isEqualTo("admin@ticketbox.com");
        assertThat(claims.get("role")).isEqualTo("ADMIN");
        assertThat(claims.get("fullName"))
                .isEqualTo(
                        jdbc.queryForObject(
                                "SELECT full_name FROM users WHERE email = 'admin@ticketbox.com'",
                                String.class));
        mvc.perform(get("/api/admin/users").header("Authorization", "Bearer " + jwt))
                .andExpect(status().isOk());
    }

    @Test
    void serviceTokenGrantsContactLookupWithTheExistingPayload() throws Exception {
        UUID id =
                jdbc.queryForObject(
                        "SELECT id FROM users WHERE email = 'admin@ticketbox.com'", UUID.class);
        String name =
                jdbc.queryForObject("SELECT full_name FROM users WHERE id = ?", String.class, id);
        mvc.perform(get("/internal/split/users/{id}", id).header("X-Service-Token", SERVICE_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id.toString()))
                .andExpect(jsonPath("$.email").value("admin@ticketbox.com"))
                .andExpect(jsonPath("$.fullName").value(name))
                .andExpect(jsonPath("$.role").value("ADMIN"))
                .andExpect(jsonPath("$.data").doesNotExist());
        mvc.perform(
                        get("/internal/split/users/{id}", UUID.randomUUID())
                                .header("X-Service-Token", SERVICE_TOKEN))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Request rejected"));
    }

    @Test
    void supportEmailLookupIsInternalAndNormalizesTheAddress() throws Exception {
        String body = "{\"email\":\" Audience@TicketBox.com \"}";
        mvc.perform(post("/internal/split/users/lookup").contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/internal/split/users/lookup").contentType(MediaType.APPLICATION_JSON)
                        .header("X-Service-Token", SERVICE_TOKEN).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("00000000-0000-0000-0000-000000000003"))
                .andExpect(jsonPath("$.email").doesNotExist());
    }

    @Test
    void passwordResetRequestsReturnUniformAcceptance() throws Exception {
        for (String email : java.util.List.of("audience@ticketbox.com", "admin@ticketbox.com", "missing@example.test")) {
            mvc.perform(post("/api/auth/password-reset").contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(java.util.Map.of("email", email))))
                    .andExpect(status().isAccepted())
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().string(""));
        }
        jdbc.update("DELETE FROM password_resets WHERE account_id=(SELECT id FROM users WHERE email='audience@ticketbox.com')");
    }

    @Test
    void onlyLatestResetLinkCanBeConsumedOnceAndOldSessionStopsWorking() throws Exception {
        String email = "reset-" + UUID.randomUUID() + "@example.test";
        String password = "existing-password";
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("email", email, "password", password, "fullName", "Fixture"))))
                .andExpect(status().isCreated());
        String loginBody = json.writeValueAsString(java.util.Map.of("email", email, "password", password));
        var login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content(loginBody))
                .andExpect(status().isOk()).andReturn().getResponse();
        String oldSession = json.readTree(login.getContentAsString()).path("data").path("accessToken").asText();
        String resetBody = json.writeValueAsString(java.util.Map.of("email", email));
        String first = issueReset(resetBody);
        String latest = issueReset(resetBody);
        String nextPassword = "replacement-password";
        assertThat(confirmReset(first, nextPassword)).isEqualTo(400);

        try (var pool = Executors.newFixedThreadPool(2)) {
            var firstUse = pool.submit(() -> confirmReset(latest, nextPassword));
            var secondUse = pool.submit(() -> confirmReset(latest, nextPassword));
            assertThat(java.util.List.of(firstUse.get(10, TimeUnit.SECONDS), secondUse.get(10, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(204, 400);
        }
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + oldSession))
                .andExpect(status().isUnauthorized());
        String expired = issueReset(resetBody);
        jdbc.update("UPDATE password_resets SET expires_at=clock_timestamp() WHERE account_id=(SELECT id FROM users WHERE email=?)", email);
        assertThat(confirmReset(expired, "password-after-expiry")).isEqualTo(400);
    }

    private String issueReset(String body) throws Exception {
        mvc.perform(post("/api/auth/password-reset").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isAccepted());
        var claimed = mvc.perform(post("/internal/split/password-reset/mail/claim").header("X-Service-Token", SERVICE_TOKEN))
                .andExpect(status().isOk()).andReturn().getResponse();
        return json.readTree(claimed.getContentAsString()).path("token").asText();
    }

    private int confirmReset(String token, String password) throws Exception {
        return mvc.perform(post("/api/auth/password-reset/confirm").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(java.util.Map.of("token", token, "password", password))))
                .andReturn().getResponse().getStatus();
    }

    @Test
    void invalidServiceTokenIsRejectedBeforeContactLookup() throws Exception {
        mvc.perform(
                        get("/internal/split/users/{id}", UUID.randomUUID())
                                .header("X-Service-Token", "invalid"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void malformedBearerIsRejectedWithThePublicErrorEnvelope() throws Exception {
        mvc.perform(get("/api/auth/me").header("Authorization", "Bearer invalid"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Vui lòng đăng nhập để tiếp tục"));
    }

    @Test
    void organizationGrantsAreBoundToTheAccountAndCurrentMembership() throws Exception {
        UUID organizer = accountId("organizer@ticketbox.com");
        String recipient = fixtureOrganizer();
        UUID buyer = accountId(recipient);
        String adminToken = login("admin@ticketbox.com");
        String organizerToken = login("organizer@ticketbox.com");
        String buyerToken = login(recipient);
        mvc.perform(get("/api/organizations").header("Authorization", login("audience@ticketbox.com")))
                .andExpect(status().isForbidden());

        UUID first = createOrganization(adminToken, "Scope test A", organizer);
        UUID second = createOrganization(adminToken, "Scope test B", organizer);
        assertThat(createOrganization(adminToken, "Scope test A", organizer)).isEqualTo(first);
        var invitation = mvc.perform(post("/api/organizations/{id}/invitations", first)
                        .header("Authorization", organizerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of(
                                "accountId", buyer, "grants", java.util.List.of("FINANCE")))))
                .andExpect(status().isCreated()).andReturn().getResponse();
        String code = json.readTree(invitation.getContentAsString()).path("data").path("code").asText();
        String accept = json.writeValueAsString(java.util.Map.of("code", code));

        mvc.perform(post("/api/organizations/invitations/accept").header("Authorization", organizerToken)
                        .contentType(MediaType.APPLICATION_JSON).content(accept))
                .andExpect(status().isNotFound());
        try (var callers = Executors.newFixedThreadPool(2)) {
            var firstAccept = callers.submit(() -> acceptInvitation(buyerToken, accept));
            var secondAccept = callers.submit(() -> acceptInvitation(buyerToken, accept));
            assertThat(firstAccept.get(10, TimeUnit.SECONDS)).isEqualTo(200);
            assertThat(secondAccept.get(10, TimeUnit.SECONDS)).isEqualTo(200);
        }
        mvc.perform(get("/internal/split/v1/organization-access/{id}", first)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", buyerToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.grants[0]").value("FINANCE"));
        mvc.perform(get("/internal/split/v1/organization-access/{id}", second)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", buyerToken))
                .andExpect(status().isForbidden());
        mvc.perform(get("/internal/split/v1/organization-access/{id}", first)
                        .header("Authorization", buyerToken))
                .andExpect(status().isUnauthorized());
        mvc.perform(put("/api/organizations/{id}/members/{accountId}", first, organizer)
                        .header("Authorization", organizerToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"grants\":[]}"))
                .andExpect(status().isConflict());
        setActive(adminToken, first, buyer, false);
        try {
            mvc.perform(get("/internal/split/v1/organization-access/{id}", first)
                            .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", buyerToken))
                    .andExpect(status().isUnauthorized());
        } finally {
            setActive(adminToken, first, buyer, true);
        }
        mvc.perform(get("/internal/split/v1/organization-access/{id}", first)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", buyerToken))
                .andExpect(status().isUnauthorized());
        String renewed = login(recipient);
        mvc.perform(get("/internal/split/v1/organization-access/{id}", first)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", renewed))
                .andExpect(status().isOk());
        mvc.perform(put("/api/organizations/{id}/members/{accountId}", first, buyer)
                        .header("Authorization", organizerToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"grants\":[]}"))
                .andExpect(status().isOk());
        mvc.perform(get("/internal/split/v1/organization-access/{id}", first)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", renewed))
                .andExpect(status().isForbidden());
        assertThat(jdbc.queryForObject("""
                        SELECT count(*) FROM organization_audit
                        WHERE organization_id = ? AND action = 'INVITATION_ACCEPTED'
                        """, Integer.class, first)).isEqualTo(1);
    }

    @Test
    void admissionGrantCanBeInvitedAndRevokedIndependently() throws Exception {
        UUID manager = accountId("organizer@ticketbox.com");
        UUID staff = accountId("staff@ticketbox.com");
        String managerToken = login("organizer@ticketbox.com");
        String staffToken = login("staff@ticketbox.com");
        UUID org = createOrganization(login("admin@ticketbox.com"), "Admission fixture", manager);
        var invited = mvc.perform(post("/api/organizations/{id}/invitations", org)
                        .header("Authorization", managerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of(
                                "accountId", staff, "grants", java.util.List.of("ADMISSION")))))
                .andExpect(status().isCreated()).andReturn().getResponse();
        String code = json.readTree(invited.getContentAsString()).path("data").path("code").asText();
        assertThat(acceptInvitation(staffToken,
                json.writeValueAsString(java.util.Map.of("code", code)))).isEqualTo(200);
        mvc.perform(get("/internal/split/v1/organization-access/{id}", org)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", staffToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.grants[0]").value("ADMISSION"));
        mvc.perform(put("/api/organizations/{id}/members/{accountId}", org, staff)
                        .header("Authorization", managerToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"grants\":[]}"))
                .andExpect(status().isOk());
        mvc.perform(get("/internal/split/v1/organization-access/{id}", org)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", staffToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void eventsGrantCanListOnlyActiveAdmissionStaffInItsOrganization() throws Exception {
        String admin = login("admin@ticketbox.com");
        UUID manager = accountId("organizer@ticketbox.com");
        UUID organization = createOrganization(admin, "Staff directory fixture", manager);
        UUID another = createOrganization(admin, "Other staff directory", manager);
        String coordinator = fixtureOrganizer();
        String memberManager = fixtureOrganizer();
        UUID availableStaff = accountId("staff@ticketbox.com");
        UUID inactiveStaff = addDirectoryFixtureStaff(false);
        UUID otherStaff = addDirectoryFixtureStaff(true);
        jdbc.update("INSERT INTO organization_members(organization_id,account_id,grants) VALUES (?,?,ARRAY['EVENTS'])",
                organization, accountId(coordinator));
        jdbc.update("INSERT INTO organization_members(organization_id,account_id,grants) VALUES (?,?,ARRAY['MEMBERS'])",
                organization, accountId(memberManager));
        for (UUID account : java.util.List.of(availableStaff, inactiveStaff)) {
            jdbc.update("INSERT INTO organization_members(organization_id,account_id,grants) VALUES (?,?,ARRAY['ADMISSION'])",
                    organization, account);
        }
        jdbc.update("INSERT INTO organization_members(organization_id,account_id,grants) VALUES (?,?,ARRAY['ADMISSION'])",
                another, otherStaff);
        String path = "/api/organizations/{id}/admission-staff";
        mvc.perform(get(path, organization).header("Authorization", login(coordinator)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.length()").value(1))
                .andExpect(jsonPath("$.data[0].accountId").value(availableStaff.toString()))
                .andExpect(jsonPath("$.data[0].email").value("staff@ticketbox.com"))
                .andExpect(jsonPath("$.data[0].fullName").isNotEmpty())
                .andExpect(jsonPath("$.data[0].grants").doesNotExist());
        mvc.perform(get(path, another).header("Authorization", login(coordinator)))
                .andExpect(status().isForbidden());
        mvc.perform(get(path, organization).header("Authorization", login(memberManager)))
                .andExpect(status().isForbidden());
        mvc.perform(get(path, organization).header("Authorization", login("staff@ticketbox.com")))
                .andExpect(status().isForbidden());
        mvc.perform(get(path, organization))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void membersWithTheMembersGrantDeactivateMembershipsInTheirOrganizationOnly() throws Exception {
        UUID organizer = accountId("organizer@ticketbox.com");
        String adminToken = login("admin@ticketbox.com");
        String organizerToken = login("organizer@ticketbox.com");
        String coordinatorEmail = fixtureOrganizer();
        UUID coordinator = accountId(coordinatorEmail);
        String coordinatorToken = login(coordinatorEmail);
        UUID organization = createOrganization(adminToken, "Member status fixture", organizer);
        UUID other = createOrganization(adminToken, "Member status other fixture", organizer);
        jdbc.update("INSERT INTO organization_members(organization_id,account_id,grants) VALUES (?,?,ARRAY['EVENTS'])",
                organization, coordinator);
        jdbc.update("INSERT INTO organization_members(organization_id,account_id,grants) VALUES (?,?,ARRAY['EVENTS'])",
                other, coordinator);
        String path = "/api/organizations/{id}/members/{accountId}/status";

        mvc.perform(put(path, organization, coordinator).header("Authorization", coordinatorToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}"))
                .andExpect(status().isForbidden());
        mvc.perform(put(path, organization, organizer).header("Authorization", organizerToken)
                        .header("Accept-Language", "en")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("You cannot deactivate your own membership"));
        mvc.perform(put(path, organization, UUID.randomUUID()).header("Authorization", organizerToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}"))
                .andExpect(status().isNotFound());
        mvc.perform(put(path, organization, coordinator).header("Authorization", organizerToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());

        mvc.perform(put(path, organization, coordinator).header("Authorization", organizerToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/organizations/{id}/members", organization).header("Authorization", organizerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.accountId=='" + coordinator + "')].membershipActive").value(false))
                .andExpect(jsonPath("$.data[?(@.accountId=='" + coordinator + "')].active").value(true));
        // the account, its session and its other memberships are untouched; only this organization denies access
        assertThat(jdbc.queryForObject("SELECT is_active FROM users WHERE id=?", Boolean.class, coordinator)).isTrue();
        mvc.perform(get("/internal/split/v1/organization-access/{id}", organization)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", coordinatorToken))
                .andExpect(status().isForbidden());
        mvc.perform(get("/internal/split/v1/organization-access/{id}", other)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", coordinatorToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.grants[0]").value("EVENTS"));
        mvc.perform(get("/api/organizations").header("Authorization", coordinatorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='" + organization + "')]").isEmpty())
                .andExpect(jsonPath("$.data[?(@.id=='" + other + "')]").isNotEmpty());
        mvc.perform(get("/api/organizations/{id}/admission-staff", organization).header("Authorization", coordinatorToken))
                .andExpect(status().isForbidden());

        // an admin acting as support may reactivate, and is refused when deactivating the last manager
        mvc.perform(put(path, organization, coordinator).header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":true}"))
                .andExpect(status().isNoContent());
        mvc.perform(get("/internal/split/v1/organization-access/{id}", organization)
                        .header("X-Service-Token", SERVICE_TOKEN).header("Authorization", coordinatorToken))
                .andExpect(status().isOk());
        mvc.perform(put(path, organization, organizer).header("Authorization", adminToken)
                        .header("Accept-Language", "en")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("At least one active member must keep the Members permission"));
        assertThat(jdbc.queryForList("""
                SELECT action FROM organization_audit WHERE organization_id = ? AND target_id = ? ORDER BY id
                """, String.class, organization, coordinator))
                .containsExactly("MEMBERSHIP_DEACTIVATED", "SUPPORT_MEMBERSHIP_REACTIVATED");
    }

    private UUID addDirectoryFixtureStaff(boolean active) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
            INSERT INTO users(id, email, full_name, password_hash, role, is_active)
            VALUES (?, ?, 'Directory staff fixture', 'fixture-only', 'STAFF', ?)
            """, id, "staff-directory-" + id + "@example.test", active);
        return id;
    }

    private void setActive(String admin, UUID organization, UUID account, boolean active) throws Exception {
        mvc.perform(put("/api/admin/organizations/{id}/members/{accountId}/status", organization, account).header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"active\":" + active + "}"))
                .andExpect(status().isNoContent());
    }

    private int acceptInvitation(String token, String body) throws Exception {
        return mvc.perform(post("/api/organizations/invitations/accept").header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andReturn().getResponse().getStatus();
    }

    @Test
    void platformCanRecoverAnOrganizationWithNoActiveManager() throws Exception {
        UUID organizer = accountId("organizer@ticketbox.com");
        String replacementEmail = fixtureOrganizer();
        UUID replacement = accountId(replacementEmail);
        String admin = login("admin@ticketbox.com");
        UUID organization = createOrganization(admin, "Recovery fixture", organizer);
        String body = json.writeValueAsString(java.util.Map.of("accountId", replacement));
        String emailBody = json.writeValueAsString(java.util.Map.of("email", replacementEmail.toUpperCase(java.util.Locale.ROOT)));

        mvc.perform(put("/api/admin/organizations/{id}/manager", organization)
                        .header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict());
        setActive(admin, organization, organizer, false);
        try {
            mvc.perform(put("/api/admin/organizations/{id}/manager", organization)
                            .header("Authorization", admin).contentType(MediaType.APPLICATION_JSON).content(emailBody))
                    .andExpect(status().isOk());
            mvc.perform(get("/api/organizations/{id}/members", organization)
                            .header("Authorization", login(replacementEmail)))
                    .andExpect(status().isOk());
        } finally {
            setActive(admin, organization, organizer, true);
        }
    }

    @Test
    void adminDirectoriesSupportSearchFiltersAndShowOrganizationFacts() throws Exception {
        String admin = login("admin@ticketbox.com");
        var buyers = json.readTree(mvc.perform(get("/api/admin/users").param("q", "AUDIENCE@ticketbox.COM")
                        .header("Authorization", admin)).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString()).path("data").path("content");
        assertThat(buyers).hasSize(1);
        assertThat(buyers.get(0).path("email").asText()).isEqualTo("audience@ticketbox.com");
        assertThat(buyers.get(0).path("role").asText()).isEqualTo("AUDIENCE");
        var admins = json.readTree(mvc.perform(get("/api/admin/users").param("role", "ADMIN").param("active", "true")
                        .header("Authorization", admin)).andReturn().getResponse().getContentAsString())
                .path("data").path("content");
        assertThat(admins).isNotEmpty().allSatisfy(user -> assertThat(user.path("role").asText()).isEqualTo("ADMIN"));
        assertThat(json.readTree(mvc.perform(get("/api/admin/users").param("q", "%").header("Authorization", admin))
                .andReturn().getResponse().getContentAsString()).path("data").path("content")).isEmpty();
        assertThat(json.readTree(mvc.perform(get("/api/admin/users").param("active", "false")
                        .header("Authorization", admin)).andReturn().getResponse().getContentAsString())
                .path("data").path("content")).allSatisfy(user -> assertThat(user.path("isActive").asBoolean()).isFalse());
        mvc.perform(get("/api/admin/users").param("q", "x".repeat(101)).header("Authorization", admin))
                .andExpect(status().isBadRequest());
        UUID audience = jdbc.queryForObject("SELECT id FROM users WHERE email='audience@ticketbox.com'", UUID.class);
        mvc.perform(get("/api/admin/users/{id}", audience).header("Authorization", admin)).andExpect(status().isOk());

        UUID manager = UUID.fromString(json.readTree(mvc.perform(get("/api/admin/users").param("q", "organizer")
                        .param("role", "ORGANIZER").header("Authorization", admin)).andReturn().getResponse()
                .getContentAsString()).path("data").path("content").get(0).path("id").asText());
        UUID org = createOrganization(admin, "Directory fixture " + UUID.randomUUID(), manager);
        var rows = json.readTree(mvc.perform(get("/api/admin/organizations").header("Authorization", admin))
                .andReturn().getResponse().getContentAsString()).path("data");
        var row = java.util.stream.StreamSupport.stream(rows.spliterator(), false)
                .filter(candidate -> org.toString().equals(candidate.path("id").asText())).findFirst().orElseThrow();
        assertThat(row.path("memberCount").asInt()).isEqualTo(1);
        assertThat(row.path("status").asText()).isEqualTo("ACTIVE");
        assertThat(row.path("createdAt").asText()).isNotBlank();
        assertThat(row.path("initialManagerId").asText()).isEqualTo(manager.toString());
    }

    @Test
    void adminUserRowsShowLastSignInAndAtMostFiveOrganizations() throws Exception {
        String admin = login("admin@ticketbox.com");
        UUID organizer = accountId("organizer@ticketbox.com");
        for (int i = 0; i < 6; i++) {
            UUID organization = UUID.randomUUID();
            jdbc.update("INSERT INTO organizations(id, name, initial_manager_id) VALUES (?, ?, ?)", organization,
                    "Directory org " + i + " " + organization, organizer);
            jdbc.update("INSERT INTO organization_members(organization_id, account_id, grants) VALUES (?, ?, "
                    + "ARRAY['MEMBERS','EVENTS'])", organization, organizer);
        }
        long before = System.currentTimeMillis();
        login("organizer@ticketbox.com");
        var rows = json.readTree(mvc.perform(get("/api/admin/users").param("q", "organizer@ticketbox.com")
                        .param("role", "ORGANIZER").header("Authorization", admin)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).path("data").path("content");
        assertThat(rows).hasSize(1);
        var row = rows.get(0);
        assertThat(java.time.Instant.parse(row.path("lastSignInAt").asText()).toEpochMilli())
                .isGreaterThanOrEqualTo(before - 2000);
        Long total = jdbc.queryForObject("SELECT count(*) FROM organization_members WHERE account_id = ?", Long.class,
                organizer);
        assertThat(total).isGreaterThan(5);
        assertThat(row.path("organizationCount").asLong()).isEqualTo(total);
        assertThat(row.path("organizations")).hasSize(5).allSatisfy(organization -> {
            assertThat(organization.path("id").asText()).isNotBlank();
            assertThat(organization.path("name").asText()).isNotBlank();
            assertThat(organization.path("role").asText()).isEqualTo("MANAGER");
        });
        UUID never = UUID.randomUUID();
        jdbc.update("INSERT INTO users(id, email, full_name, password_hash, role, is_active, created_at, updated_at) "
                + "SELECT ?, 'never.signed.in@ticketbox.com', 'Never Signed', password_hash, 'ORGANIZER', true, now(), now() "
                + "FROM users WHERE email = 'organizer@ticketbox.com'", never);
        var idle = json.readTree(mvc.perform(get("/api/admin/users").param("q", "never.signed.in")
                        .param("role", "ORGANIZER").header("Authorization", admin)).andReturn().getResponse()
                .getContentAsString()).path("data").path("content").get(0);
        assertThat(idle.has("lastSignInAt")).isFalse();
        assertThat(idle.path("organizations")).isEmpty();
        assertThat(idle.path("organizationCount").asInt()).isZero();
    }

    @Test
    void membershipRoleFollowsTheGrants() throws Exception {
        String admin = login("admin@ticketbox.com");
        UUID organization = UUID.randomUUID();
        UUID founder = accountId("organizer@ticketbox.com");
        jdbc.update("INSERT INTO organizations(id, name, initial_manager_id) VALUES (?, ?, ?)", organization,
                "Role mapping " + organization, founder);
        String[][] accounts = {{"role.staff@ticketbox.com", "ADMISSION", "STAFF"},
                {"role.member@ticketbox.com", "EVENTS,FINANCE", "MEMBER"},
                {"role.manager@ticketbox.com", "MEMBERS,EVENTS", "MANAGER"}};
        for (String[] account : accounts) {
            UUID id = UUID.randomUUID();
            jdbc.update("INSERT INTO users(id, email, full_name, password_hash, role, is_active, created_at, updated_at) "
                    + "SELECT ?, ?, 'Role fixture', password_hash, 'ORGANIZER', true, now(), now() "
                    + "FROM users WHERE email = 'organizer@ticketbox.com'", id, account[0]);
            jdbc.update("INSERT INTO organization_members(organization_id, account_id, grants) VALUES (?, ?, "
                    + "string_to_array(?, ','))", organization, id, account[1]);
            var row = json.readTree(mvc.perform(get("/api/admin/users").param("q", account[0])
                            .param("role", "ORGANIZER").header("Authorization", admin)).andReturn().getResponse()
                    .getContentAsString()).path("data").path("content").get(0);
            assertThat(row.path("organizations")).hasSize(1);
            assertThat(row.path("organizations").get(0).path("role").asText()).isEqualTo(account[2]);
        }
    }

    private UUID createOrganization(String token, String name, UUID manager) throws Exception {
        var response = mvc.perform(post("/api/admin/organizations")
                        .header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of(
                                "name", name, "initialManagerId", manager))))
                .andExpect(status().isCreated()).andReturn().getResponse();
        return UUID.fromString(json.readTree(response.getContentAsString()).path("data").path("id").asText());
    }

    private String fixtureOrganizer() throws Exception {
        String email = "organizer-fixture-" + UUID.randomUUID() + "@example.test";
        mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("email", email, "password", "password123",
                                "fullName", "Organizer fixture"))))
                .andExpect(status().isCreated());
        jdbc.update("UPDATE users SET role='ORGANIZER' WHERE email=?", email);
        return email;
    }

    private UUID accountId(String email) {
        return jdbc.queryForObject("SELECT id FROM users WHERE email = ?", UUID.class, email);
    }

    private String login(String email) throws Exception {
        var response = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(java.util.Map.of("email", email, "password", "password123"))))
                .andExpect(status().isOk()).andReturn().getResponse();
        return "Bearer " + json.readTree(response.getContentAsString()).path("data").path("accessToken").asText();
    }

    @Test
    void startupIsFencedWhileTheCutoverMarkerIsNotReady() {
        jdbc.update(
                "INSERT INTO split_cutover_marker (id, source_digest, ready) VALUES (1, 'fixture',"
                        + " false)");
        try {
            assertThatThrownBy(
                            () ->
                                    new SpringApplicationBuilder(IdentityApplication.class)
                                            .run(
                                                    "--server.port=0",
                                                    "--spring.datasource.url="
                                                            + POSTGRES.getJdbcUrl(),
                                                    "--spring.datasource.username="
                                                            + POSTGRES.getUsername(),
                                                    "--spring.datasource.password="
                                                            + POSTGRES.getPassword(),
                                                    "--spring.flyway.user="
                                                            + POSTGRES.getUsername(),
                                                    "--spring.flyway.password="
                                                            + POSTGRES.getPassword(),
                                                    "--ticketbox.security.jwt.secret=" + JWT_SECRET,
                                                    "--split.token=" + SERVICE_TOKEN)
                                            .close())
                    .hasRootCauseMessage(
                            "Service data cutover is incomplete; consult the migration manifest");
        } finally {
            jdbc.update("DELETE FROM split_cutover_marker WHERE id = 1");
        }
    }
}
