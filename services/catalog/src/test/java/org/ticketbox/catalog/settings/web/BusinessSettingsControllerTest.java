package org.ticketbox.catalog.settings.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.ticketbox.catalog.config.SecurityConfig;
import org.ticketbox.catalog.infrastructure.security.JwtService;
import org.ticketbox.catalog.settings.application.BusinessSettings;
import org.ticketbox.catalog.settings.application.OrganizationSalesPermissions;
import org.ticketbox.catalog.settings.application.OrganizationSalesPermissions.Permission;

import java.util.List;
import java.util.UUID;

@WebMvcTest(
        controllers = BusinessSettingsController.class,
        properties = {
            "ticketbox.ai.api-key=sk-test-ai-key-123456",
            "ticketbox.cloudinary.cloud-name=demo-cloud",
            "ticketbox.security.jwt.secret=catalog-settings-jwt-secret-value-0123456789-0123456789-0123456789"
        })
@Import(SecurityConfig.class)
class BusinessSettingsControllerTest {
    @Autowired MockMvc mockMvc;
    @MockBean JwtService jwtService;
    @MockBean org.ticketbox.catalog.web.security.OrganizationAccess access;
    @MockBean BusinessSettings settings;
    @MockBean OrganizationSalesPermissions permissions;

    @Test
    void siteSettingsArePublic() throws Exception {
        when(settings.siteLinks()).thenReturn(new BusinessSettings.SiteLinks("https://help.example.test", null));
        mockMvc.perform(get("/api/catalog/site-settings"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.supportUrl").value("https://help.example.test"));
    }

    @Test
    void invalidLinkIsRejectedWithTheField() throws Exception {
        when(access.preHandle(any(), any(), any())).thenReturn(true);
        var real = new BusinessSettings(new org.ticketbox.catalog.settings.application.port.BusinessSettingStore() {
            @Override public java.util.Map<String, Stored> all() { return java.util.Map.of(); }
            @Override public void save(String key, String value, UUID actor) {}
        });
        when(settings.update(any(), any(), any())).thenAnswer(i -> real.update(i.getArgument(0), i.getArgument(1), i.getArgument(2)));
        mockMvc.perform(put("/api/admin/business-settings/catalog/site.supportUrl")
                        .with(authentication(auth("ADMIN"))).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":\"http://insecure.example.test\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details.field").value("site.supportUrl"));
    }

    @Test
    void salesPermissionIsAdminOnly() throws Exception {
        when(access.preHandle(any(), any(), any())).thenReturn(true);
        UUID org = UUID.randomUUID();
        
        when(permissions.set(any(), anyBoolean(), any()))
                .thenReturn(new Permission(org, true, true, null, null));
        mockMvc.perform(put("/api/admin/organizations/" + org + "/sales-permission")
                        .with(authentication(auth("ADMIN"))).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.enabled").value(true));
        mockMvc.perform(put("/api/admin/organizations/" + org + "/sales-permission")
                        .with(authentication(auth("ORGANIZER"))).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enabled\":true}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/admin/business-settings/catalog").with(authentication(auth("ORGANIZER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void systemStatusNamesNoSecretsOrEnvironmentVariables() throws Exception {
        when(access.preHandle(any(), any(), any())).thenReturn(true);
        var body = mockMvc.perform(get("/api/admin/system-status/catalog").with(authentication(auth("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.checks[?(@.code=='POSTER_STORAGE')].state").value("NOT_CONFIGURED"))
                .andExpect(jsonPath("$.data.checks[?(@.code=='ARTIST_BIO_AI')].state").value("OK"))
                .andReturn().getResponse().getContentAsString();
        org.assertj.core.api.Assertions.assertThat(body).doesNotContain("sk-test", "demo-cloud", "CLOUDINARY", "ARTIST_BIO_AI_API_KEY");
    }

    private UsernamePasswordAuthenticationToken auth(String role) {
        return new UsernamePasswordAuthenticationToken(
                UUID.randomUUID().toString(), null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
