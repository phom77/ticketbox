package com.ticketbox.notifications.web;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.core.env.Environment;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Read-only, allow-listed view of Notification configuration for platform administrators. */
@RestController
public class AdminSettingsApi {
    private final Environment environment;
    private final ApiMessages messages;

    public AdminSettingsApi(Environment environment, ApiMessages messages) {
        this.environment = environment;
        this.messages = messages;
    }

    public record Setting(String key, String value, String source) {}

    public record Settings(String service, List<Setting> values) {}

    @GetMapping("/api/admin/settings/notification")
    public ResponseEntity<Map<String, Object>> settings(Locale locale, HttpServletResponse response) {
        var values = List.of(
                new Setting("email.configured", configured("spring.mail.host"), "MAIL_HOST"),
                new Setting("email.host", text("spring.mail.host", "not set"), "MAIL_HOST"),
                new Setting("email.port", text("spring.mail.port", "1025"), "MAIL_PORT"),
                new Setting("email.sender", "noreply@ticketbox.vn", "built-in"),
                new Setting("passwordReset.webOrigin", url("notification.password-reset-web-origin"), "PASSWORD_RESET_WEB_ORIGIN"),
                new Setting("delivery.intervalMs", text("notification.delivery-interval-ms", "1000"), "notification.delivery-interval-ms"));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of(
                "code", 200,
                "message", messages.responseText("response.success", locale, response),
                "timestamp", Instant.now(),
                "data", new Settings("notification", values)));
    }

    private String text(String property, String fallback) {
        String value = environment.getProperty(property);
        return value == null || value.isBlank() ? fallback : value.strip();
    }

    private String configured(String... properties) {
        for (String property : properties) {
            String value = environment.getProperty(property);
            if (value == null || value.isBlank()) return "no";
        }
        return "yes";
    }

    /** A URL is shown only without embedded credentials. */
    private String url(String property) {
        String value = text(property, "");
        if (value.isEmpty()) return "not set";
        return value.matches("(?i)^[a-z][a-z0-9+.-]*://[^/?#]*@.*") ? "hidden" : value;
    }
}
