package org.ticketbox.identity.web;

import org.springframework.core.env.Environment;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.ticketbox.identity.web.security.SessionAccess;

import java.time.Duration;
import java.util.List;

/** Read-only, allow-listed view of Identity configuration for platform administrators. */
@RestController
public class AdminSettingsController {
    private final Environment environment;
    private final SessionAccess sessions;

    public AdminSettingsController(Environment environment, SessionAccess sessions) {
        this.environment = environment;
        this.sessions = sessions;
    }

    public record Setting(String key, String value, String source) {}

    public record Settings(String service, List<Setting> values) {}

    @GetMapping("/api/admin/settings/identity")
    public ResponseEntity<ApiResponse<Settings>> settings(
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        sessions.requirePlatformAdmin(authorization);
        long ms;
        try {
            ms = Long.parseLong(text("ticketbox.security.jwt.expiration-ms", "86400000"));
        } catch (NumberFormatException invalid) {
            ms = 86_400_000L;
        }
        var values = List.of(
                new Setting("session.lifetime", Duration.ofMillis(ms).toString(), "ticketbox.security.jwt.expiration-ms"),
                new Setting("passwordReset.configured", configured("ticketbox.reset.key"), "PASSWORD_RESET_KEY"),
                new Setting("passwordReset.linkLifetime", "PT24H", "built-in"),
                new Setting("web.allowedOrigins", url("ticketbox.web.allowed-origins"), "APP_ALLOWED_ORIGINS"),
                new Setting("logo.storageConfigured",
                        configured("ticketbox.cloudinary.cloud-name", "ticketbox.cloudinary.api-key",
                                "ticketbox.cloudinary.api-secret"),
                        "CLOUDINARY_CLOUD_NAME"));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(new Settings("identity", values)));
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
