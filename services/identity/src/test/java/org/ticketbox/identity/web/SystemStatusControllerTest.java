package org.ticketbox.identity.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.ticketbox.identity.config.SecurityConfig;
import org.ticketbox.identity.infrastructure.security.JwtService;

import java.util.List;
import java.util.UUID;

@WebMvcTest(
        controllers = SystemStatusController.class,
        properties = {
            "ticketbox.reset.key=identity-reset-key-secret-0123456789012345",
            "ticketbox.cloudinary.cloud-name=demo-cloud",
            "ticketbox.cloudinary.api-key=cloudinary-key-123456",
            "ticketbox.cloudinary.api-secret=cloudinary-secret-123456",
            "ticketbox.web.allowed-origins=https://user:origin-password@app.example.test",
            "ticketbox.security.jwt.secret=identity-settings-jwt-secret-value-0123456789-0123456789-0123456789",
            "spring.datasource.url=jdbc:postgresql://db-user:db-password@db:5432/catalog",
            "spring.datasource.password=db-password-value"
        })
@Import({SecurityConfig.class, GlobalExceptionHandler.class})
class SystemStatusControllerTest {
    static final List<String> SECRETS = List.of("identity-reset-key-secret", "origin-password", "cloudinary-key-123456",
            "cloudinary-secret-123456", "identity-settings-jwt-secret-value", "db-password");

    @Autowired MockMvc mockMvc;
    @MockBean JwtService jwtService;
    @MockBean org.ticketbox.identity.web.security.SessionAccess sessions;
    @MockBean org.ticketbox.identity.auth.application.CurrentSession currentSession;
    @Test
    void adminSeesChecksWithoutSecretsOrEnvironmentNames() throws Exception {
        var result = mockMvc.perform(get("/api/admin/system-status/identity").header("Authorization", "Bearer token").with(authentication(auth("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.service").value("identity"))
                .andExpect(jsonPath("$.data.checks[?(@.code=='PASSWORD_RESET')].state").value("OK"))
                .andExpect(jsonPath("$.data.checks[?(@.code=='LOGO_STORAGE')].state").value("OK"))
                .andReturn();
        String body = result.getResponse().getContentAsString();
        for (String secret : SECRETS) assertThat(body).doesNotContain(secret);
        assertThat(body).doesNotContain("PASSWORD_RESET_KEY", "CLOUDINARY").doesNotContain("jdbc:").doesNotContainPattern("://[^/\"\\s]*@");
    }

    @Test
    void nonAdminsAreDenied() throws Exception {
        when(sessions.requirePlatformAdmin(any()))
                .thenThrow(new org.ticketbox.identity.application.error.AppException(
                        org.ticketbox.identity.application.error.ErrorCode.FORBIDDEN, "error.forbidden"));
        for (String role : List.of("ORGANIZER", "AUDIENCE", "STAFF")) {
            mockMvc.perform(get("/api/admin/system-status/identity").header("Authorization", "Bearer token")
                            .with(authentication(auth(role))))
                    .andExpect(status().isForbidden());
        }
        mockMvc.perform(get("/api/admin/system-status/identity")).andExpect(status().isUnauthorized());
    }

    private UsernamePasswordAuthenticationToken auth(String role) {
        return new UsernamePasswordAuthenticationToken(
                UUID.randomUUID().toString(), null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
