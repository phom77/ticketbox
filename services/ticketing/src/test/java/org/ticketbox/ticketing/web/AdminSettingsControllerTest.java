package org.ticketbox.ticketing.web;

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
import org.ticketbox.ticketing.config.SecurityConfig;
import org.ticketbox.ticketing.infrastructure.security.JwtService;

import java.util.List;
import java.util.UUID;

@WebMvcTest(
        controllers = AdminSettingsController.class,
        properties = {
            "ticketbox.queue.adaptive-enabled=true",
            "ticketbox.payments.service-token=ticketing-payment-service-token-secret-0123456789",
            "split.token=ticketing-split-token-secret-0123456789012345",
            "ticketbox.security.jwt.secret=ticketing-settings-jwt-secret-value-0123456789-0123456789-0123456789",
            "spring.datasource.url=jdbc:postgresql://db-user:db-password@db:5432/catalog",
            "spring.datasource.password=db-password-value"
        })
@Import(SecurityConfig.class)
class AdminSettingsControllerTest {
    static final List<String> SECRETS = List.of("ticketing-payment-service-token-secret", "ticketing-split-token-secret", "ticketing-settings-jwt-secret-value", "db-password");

    @Autowired MockMvc mockMvc;
    @MockBean JwtService jwtService;
    @MockBean org.ticketbox.ticketing.web.security.OrganizationAccess access;
    @MockBean org.ticketbox.ticketing.payment.application.port.PaymentGatewayClient payment;
    @Test
    void adminSeesAllowListedValuesWithoutSecrets() throws Exception {
        when(access.preHandle(any(), any(), any())).thenReturn(true);
        var result = mockMvc.perform(get("/api/admin/settings/ticketing").with(authentication(auth("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.service").value("ticketing"))
                .andExpect(jsonPath("$.data.values[?(@.key=='queue.adaptiveEnabled')].value").value("true"))
                .andReturn();
        String body = result.getResponse().getContentAsString();
        for (String secret : SECRETS) assertThat(body).doesNotContain(secret);
        assertThat(body).doesNotContain("jdbc:").doesNotContainPattern("://[^/\"\\s]*@");
    }

    @Test
    void paymentValuesComeFromThePaymentServiceAndAreAdminOnly() throws Exception {
        when(access.preHandle(any(), any(), any())).thenReturn(true);
        when(payment.settings()).thenReturn(List.of(java.util.Map.of("key", "provider.momo", "value", "configured",
                "source", "MOMO_PARTNER_CODE")));
        mockMvc.perform(get("/api/admin/settings/payment").with(authentication(auth("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data.service").value("payment"))
                .andExpect(jsonPath("$.data.values[0].key").value("provider.momo"));
        mockMvc.perform(get("/api/admin/settings/payment").with(authentication(auth("ORGANIZER"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void nonAdminsAreDenied() throws Exception {
        for (String role : List.of("ORGANIZER", "AUDIENCE", "STAFF")) {
            mockMvc.perform(get("/api/admin/settings/ticketing").with(authentication(auth(role))))
                    .andExpect(status().isForbidden());
        }
        mockMvc.perform(get("/api/admin/settings/catalog")).andExpect(status().isUnauthorized());
    }

    private UsernamePasswordAuthenticationToken auth(String role) {
        return new UsernamePasswordAuthenticationToken(
                UUID.randomUUID().toString(), null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
