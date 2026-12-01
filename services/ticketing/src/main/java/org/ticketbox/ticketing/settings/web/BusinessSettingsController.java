package org.ticketbox.ticketing.settings.web;

import com.fasterxml.jackson.annotation.JsonProperty;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.ticketbox.ticketing.settings.application.BusinessSettings;
import org.ticketbox.ticketing.settings.application.BusinessSettings.Entry;
import org.ticketbox.ticketing.web.ApiResponse;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Platform administrators view and change Ticketing business settings (ADMIN only by the /api/admin rule). */
@RestController
public class BusinessSettingsController {
    private final BusinessSettings settings;

    public BusinessSettingsController(BusinessSettings settings) {
        this.settings = settings;
    }

    public record Item(String key, long value, @JsonProperty("default") long defaultValue, String unit,
                       long min, long max, UUID updatedBy, OffsetDateTime updatedAt) {
        static Item of(Entry e) {
            return new Item(e.key(), e.value(), e.defaultValue(), e.unit(), e.min(), e.max(), e.updatedBy(),
                    e.updatedAt());
        }
    }

    public record SetValue(Object value) {}

    @GetMapping("/api/admin/business-settings/ticketing")
    public ResponseEntity<ApiResponse<List<Item>>> list() {
        return ok(settings.list().stream().map(Item::of).toList());
    }

    @PutMapping("/api/admin/business-settings/ticketing/{key}")
    public ResponseEntity<ApiResponse<Item>> save(Authentication authentication, @PathVariable String key,
                                                  @RequestBody(required = false) SetValue body) {
        var entry = settings.update(key, body == null ? null : body.value(), UUID.fromString(authentication.getName()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return ok(Item.of(entry));
    }

    @ExceptionHandler(BusinessSettings.Rejected.class)
    public ResponseEntity<ApiResponse<Void>> rejected(BusinessSettings.Rejected rejected) {
        var d = rejected.definition();
        return ResponseEntity.badRequest().body(ApiResponse.error(400, "error.settings.out-of-range",
                Map.of("field", d.key(), "min", String.valueOf(d.min()), "max", String.valueOf(d.max()),
                        "unit", d.unit())));
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(body));
    }
}
