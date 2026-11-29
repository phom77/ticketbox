package org.ticketbox.ticketing.settings.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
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
import org.ticketbox.ticketing.config.SecurityConfig;
import org.ticketbox.ticketing.infrastructure.security.JwtService;
import org.ticketbox.ticketing.settings.application.BusinessSettings;
import org.ticketbox.ticketing.settings.application.BusinessSettings.Entry;
import org.ticketbox.ticketing.settings.application.port.BusinessSettingStore;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@WebMvcTest(
        controllers = {BusinessSettingsController.class, PaymentSystemStatusController.class},
        properties = {
            "ticketbox.payments.service-token=ticketing-payment-service-token-secret-0123456789",
            "split.token=ticketing-split-token-secret-0123456789012345",
            "ticketbox.security.jwt.secret=ticketing-settings-jwt-secret-value-0123456789-0123456789-0123456789"
        })
@Import(SecurityConfig.class)
class BusinessSettingsControllerTest {
    @Autowired MockMvc mockMvc;
    @MockBean JwtService jwtService;
    @MockBean org.ticketbox.ticketing.web.security.OrganizationAccess access;
    @MockBean BusinessSettings settings;
    @MockBean org.ticketbox.ticketing.payment.application.port.PaymentGatewayClient payment;

    @Test
    void adminListsAndSavesSettings() throws Exception {
        when(access.preHandle(any(), any(), any())).thenReturn(true);
        var entry = new Entry("order.unpaidExpiry", 20, 15, "minutes", 5, 60, UUID.randomUUID(), OffsetDateTime.now());
        when(settings.list()).thenReturn(List.of(entry));
        when(settings.update(org.mockito.ArgumentMatchers.eq("order.unpaidExpiry"), any(), any()))
                .thenReturn(Optional.of(entry));
        mockMvc.perform(get("/api/admin/business-settings/ticketing").with(authentication(auth("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.data[0].key").value("order.unpaidExpiry"))
                .andExpect(jsonPath("$.data[0].default").value(15))
                .andExpect(jsonPath("$.data[0].max").value(60));
        mockMvc.perform(put("/api/admin/business-settings/ticketing/order.unpaidExpiry")
                        .with(authentication(auth("ADMIN"))).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":20}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.value").value(20));
    }

    @Test
    void outOfRangeIsRejectedWithFieldAndRange() throws Exception {
        when(access.preHandle(any(), any(), any())).thenReturn(true);
        var real = new BusinessSettings(new BusinessSettingStore() {
            @Override public java.util.Map<String, Stored> all() { return java.util.Map.of(); }
            @Override public void save(String key, long value, UUID actor) {}
        }, Duration.ofMinutes(15), Duration.ofMinutes(10), Duration.ofHours(1), 8, 32);
        when(settings.update(any(), any(), any())).thenAnswer(i -> real.update(i.getArgument(0), i.getArgument(1), i.getArgument(2)));
        mockMvc.perform(put("/api/admin/business-settings/ticketing/queue.admissionCapacity")
                        .with(authentication(auth("ADMIN"))).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"value\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details.field").value("queue.admissionCapacity"))
                .andExpect(jsonPath("$.details.min").value("1"))
                .andExpect(jsonPath("$.details.max").value("500"));
    }

    @Test
    void nonAdminsAreDenied() throws Exception {
        for (String role : List.of("ORGANIZER", "AUDIENCE", "STAFF")) {
            mockMvc.perform(get("/api/admin/business-settings/ticketing").with(authentication(auth(role))))
                    .andExpect(status().isForbidden());
            mockMvc.perform(put("/api/admin/business-settings/ticketing/order.unpaidExpiry")
                            .with(authentication(auth(role))).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"value\":20}"))
                    .andExpect(status().isForbidden());
        }
        mockMvc.perform(get("/api/admin/business-settings/ticketing")).andExpect(status().isUnauthorized());
    }

    @Test
    void paymentStatusReportsProvidersWithoutSecretsAndDegradesWhenUnreachable() throws Exception {
        when(access.preHandle(any(), any(), any())).thenReturn(true);
        when(payment.availableProviders()).thenReturn(List.of("MOCK", "MOMO"));
        mockMvc.perform(get("/api/admin/system-status/payment").with(authentication(auth("ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.checks[?(@.code=='PAYMENT_PROVIDER_MOMO')].state").value("OK"))
                .andExpect(jsonPath("$.data.checks[?(@.code=='PAYMENT_PROVIDER_VNPAY')].state").value("NOT_CONFIGURED"));
        when(payment.availableProviders()).thenThrow(new IllegalStateException("down"));
        mockMvc.perform(get("/api/admin/system-status/payment").with(authentication(auth("ADMIN"))))
                .andExpect(jsonPath("$.data.checks[0].state").value("DEGRADED"));
        mockMvc.perform(get("/api/admin/system-status/payment").with(authentication(auth("ORGANIZER"))))
                .andExpect(status().isForbidden());
    }

    private UsernamePasswordAuthenticationToken auth(String role) {
        return new UsernamePasswordAuthenticationToken(
                UUID.randomUUID().toString(), null, List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }
}
