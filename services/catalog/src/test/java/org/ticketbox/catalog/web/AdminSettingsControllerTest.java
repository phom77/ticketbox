package org.ticketbox.catalog.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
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
import org.ticketbox.catalog.config.SecurityConfig;
import org.ticketbox.catalog.infrastructure.security.JwtService;

import java.util.List;
import java.util.UUID;

@WebMvcTest(
        controllers = AdminSettingsController.class,
        properties = {
            "ticketbox.performance-sales.organizations=*",
            "ticketbox.ai.api-key=sk-test-ai-key-123456",
            "ticketbox.ai.base-url=https://ai-user:ai-password@ai.example.test/v1",
            "ticketbox.cloudinary.cloud-name=demo-cloud",
            "ticketbox.cloudinary.api-key=cloudinary-key-123456",
            "ticketbox.cloudinary.api-secret=cloudinary-secret-123456",
            "ticketbox.security.jwt.secret=catalog-settings-jwt-secret-value-0123456789-0123456789-0123456789",
            "spring.datasource.url=jdbc:postgresql://db-user:db-password@db:5432/catalog",
            "spring.datasource.password=db-password-value"
        })
@Import(SecurityConfig.class)
class AdminSettingsControllerTest {
    static final List<String> SECRETS = List.of("sk-test-ai-key-123456", "ai-password", "cloudinary-key-123456",
            "cloudinary-secret-123456", "catalog-settings-jwt-secret-value", "db-password");

    @Autowired MockMvc mockMvc;
    @MockBean JwtService jwtService;
    @MockBean org.ticketbox.catalog.web.security.OrganizationAccess access;

    @Test
    void adminSeesAllowListedValuesWithoutSecrets() throws Exception {
        when(access.preHandle(any(), any(), any())).thenReturn(true);
        var result = mockMvc.perform(get("/api/admin/settings/catalog").with(authentication(auth("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.service").value("catalog"))
                .andExpect(jsonPath("$.data.values[?(@.key=='publication.organizations')].value").value("all"))
                .andExpect(jsonPath("$.data.values[?(@.key=='artistBio.providerConfigured')].value").value("yes"))
                .andExpect(jsonPath("$.data.values[?(@.key=='poster.storageConfigured')].value").value("yes"))
                .andReturn();
        String body = result.getResponse().getContentAsString();
        for (String secret : SECRETS) assertThat(body).doesNotContain(secret);
        assertThat(body).doesNotContain("jdbc:").doesNotContainPattern("://[^/\"\\s]*@");
    }

    @Test
    void nonAdminsAreDenied() throws Exception {
        for (String role : List.of("ORGANIZER", "AUDIENCE", "STAFF")) {
            mockMvc.perform(get("/api/admin/settings/catalog").with(authentication(auth(role))))
                    .andExpect(status().isForbidden());
        }
        mockMvc.perform(get("/api/admin/settings/catalog")).andExpect(status().isUnauthorized());
    }

    private UsernamePasswordAuthenticationToken auth(String role) {
        return new UsernamePasswordAuthenticationToken(
                UUID.randomUUID().toString(), null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
