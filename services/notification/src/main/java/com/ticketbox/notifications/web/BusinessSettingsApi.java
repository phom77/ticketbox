package com.ticketbox.notifications.web;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.ticketbox.notifications.application.BusinessSettings;

import jakarta.servlet.http.HttpServletResponse;

import org.springframework.core.env.Environment;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/** Notification business settings and system status for platform administrators (ADMIN by security rules). */
@RestController
public class BusinessSettingsApi {
    private final BusinessSettings settings;
    private final Environment environment;
    private final ApiMessages messages;

    public BusinessSettingsApi(BusinessSettings settings, Environment environment, ApiMessages messages) {
        this.settings = settings;
        this.environment = environment;
        this.messages = messages;
    }

    public record Item(String key, String value, @JsonProperty("default") String defaultValue, String rule,
                       int maxLength, UUID updatedBy, OffsetDateTime updatedAt) {
        static Item of(BusinessSettings.Entry e) {
            return new Item(e.key(), e.value(), e.defaultValue(), e.rule(), e.maxLength(), e.updatedBy(), e.updatedAt());
        }
    }

    public record SetValue(Object value) {}

    public record Check(String code, String state) {}

    public record Status(String service, List<Check> checks) {}

    @GetMapping("/api/admin/business-settings/notification")
    public ResponseEntity<Map<String, Object>> list(Locale locale, HttpServletResponse response) {
        return ok(settings.list().stream().map(Item::of).toList(), locale, response);
    }

    @PutMapping("/api/admin/business-settings/notification/{key}")
    public ResponseEntity<Map<String, Object>> save(Authentication authentication, @PathVariable String key,
                                                    @RequestBody(required = false) SetValue body, Locale locale,
                                                    HttpServletResponse response) {
        var entry = settings.update(key, body == null ? null : body.value(), UUID.fromString(authentication.getName()));
        if (entry.isEmpty()) return error(404, "error.settings.unknown", Map.of(), locale, response);
        return ok(Item.of(entry.get()), locale, response);
    }

    @GetMapping("/api/admin/system-status/notification")
    public ResponseEntity<Map<String, Object>> status(Locale locale, HttpServletResponse response) {
        String host = environment.getProperty("spring.mail.host");
        return ok(new Status("notification", List.of(new Check("EMAIL_DELIVERY",
                host == null || host.isBlank() ? "NOT_CONFIGURED" : "OK"))), locale, response);
    }

    @ExceptionHandler(BusinessSettings.Rejected.class)
    public ResponseEntity<Map<String, Object>> rejected(BusinessSettings.Rejected rejected, Locale locale,
                                                        HttpServletResponse response) {
        var d = rejected.definition();
        return error(400, "error.settings.invalid-value",
                Map.of("field", d.key(), "rule", d.rule(), "maxLength", String.valueOf(d.maxLength())), locale, response);
    }

    private ResponseEntity<Map<String, Object>> ok(Object data, Locale locale, HttpServletResponse response) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of(
                "code", 200,
                "message", messages.responseText("response.success", locale, response),
                "timestamp", Instant.now(),
                "data", data));
    }

    private ResponseEntity<Map<String, Object>> error(int status, String key, Map<String, String> details,
                                                      Locale locale, HttpServletResponse response) {
        var body = new LinkedHashMap<String, Object>();
        body.put("code", status);
        body.put("message", messages.responseText(key, locale, response));
        body.put("timestamp", Instant.now());
        if (!details.isEmpty()) body.put("details", details);
        return ResponseEntity.status(status).body(body);
    }
}
