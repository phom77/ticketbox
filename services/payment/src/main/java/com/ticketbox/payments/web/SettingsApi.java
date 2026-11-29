package com.ticketbox.payments.web;

import com.ticketbox.payments.application.PaymentFacade;

import org.springframework.core.env.Environment;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

/** Non-secret provider settings, read by Ticketing for the Admin Settings page. Service-token only. */
@RestController
public class SettingsApi {
    private final Environment environment;
    private final PaymentFacade facade;

    public SettingsApi(Environment environment, PaymentFacade facade) {
        this.environment = environment;
        this.facade = facade;
    }

    public record Setting(String key, String value, String source) {}

    @GetMapping("/internal/settings")
    public ResponseEntity<Map<String, Object>> settings() {
        var available = facade.availableProviders();
        String profiles = String.join(",", environment.getActiveProfiles());
        var values = List.of(
                new Setting("profile", profiles.isEmpty() ? "default" : profiles, "TICKETBOX_PAYMENT_PROFILE"),
                new Setting("provider.mock", state(available, "MOCK"), "TICKETBOX_PAYMENT_PROFILE"),
                new Setting("provider.momo", state(available, "MOMO"), "MOMO_PARTNER_CODE"),
                new Setting("provider.momo.mode", mode("ticketbox.payment.momo.api-endpoint", "test-payment"), "MOMO_API_ENDPOINT"),
                new Setting("provider.vnpay", state(available, "VNPAY"), "VNPAY_TMN_CODE"),
                new Setting("provider.vnpay.mode", mode("ticketbox.payment.vnpay.pay-url", "sandbox"), "VNPAY_PAY_URL"),
                new Setting("worker.intervalMs", environment.getProperty("payment.worker-interval-ms", "1000"),
                        "payment.worker-interval-ms"));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(Map.of("service", "payment", "values", values));
    }

    private static String state(List<String> available, String provider) {
        return available.contains(provider) ? "configured" : "not configured";
    }

    private String mode(String property, String sandboxMarker) {
        String url = environment.getProperty(property, "");
        if (url.isBlank()) return "unknown";
        return url.toLowerCase().contains(sandboxMarker) ? "sandbox" : "production";
    }
}
