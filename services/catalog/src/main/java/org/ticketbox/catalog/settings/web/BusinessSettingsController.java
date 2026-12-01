package org.ticketbox.catalog.settings.web;

import com.fasterxml.jackson.annotation.JsonProperty;

import org.springframework.core.env.Environment;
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
import org.ticketbox.catalog.settings.application.BusinessSettings;
import org.ticketbox.catalog.settings.application.BusinessSettings.Entry;
import org.ticketbox.catalog.settings.application.OrganizationSalesPermissions;
import org.ticketbox.catalog.web.ApiResponse;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Catalog business settings for platform administrators (ADMIN by the /api/admin rule), the public site
 * links for the buyer web, organization sales permissions and a plain-language system status.
 */
@RestController
public class BusinessSettingsController {
    private final BusinessSettings settings;
    private final OrganizationSalesPermissions permissions;
    private final Environment environment;

    public BusinessSettingsController(BusinessSettings settings, OrganizationSalesPermissions permissions,
                                      Environment environment) {
        this.settings = settings;
        this.permissions = permissions;
        this.environment = environment;
    }

    public record Item(String key, String value, @JsonProperty("default") String defaultValue, String unit,
                       int maxLength, UUID updatedBy, OffsetDateTime updatedAt) {
        static Item of(Entry e) {
            return new Item(e.key(), e.value(), e.defaultValue(), e.unit(), e.maxLength(), e.updatedBy(),
                    e.updatedAt());
        }
    }

    public record SetValue(Object value) {}

    public record SetPermission(Boolean enabled) {}

    public record Check(String code, String state) {}

    public record Status(String service, List<Check> checks) {}

    @GetMapping("/api/admin/business-settings/catalog")
    public ResponseEntity<ApiResponse<List<Item>>> list() {
        return ok(settings.list().stream().map(Item::of).toList());
    }

    @PutMapping("/api/admin/business-settings/catalog/{key}")
    public ResponseEntity<ApiResponse<Item>> save(Authentication authentication, @PathVariable String key,
                                                  @RequestBody(required = false) SetValue body) {
        var entry = settings.update(key, body == null ? null : body.value(), UUID.fromString(authentication.getName()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        return ok(Item.of(entry));
    }

    /** Public: the links the buyer web shows; a missing link is null. */
    @GetMapping("/api/catalog/site-settings")
    public ResponseEntity<ApiResponse<BusinessSettings.SiteLinks>> siteSettings() {
        return ResponseEntity.ok().cacheControl(CacheControl.maxAge(java.time.Duration.ofSeconds(30)).cachePublic())
                .body(ApiResponse.success(settings.siteLinks()));
    }

    @GetMapping("/api/admin/organizations/{id}/sales-permission")
    public ResponseEntity<ApiResponse<OrganizationSalesPermissions.Permission>> permission(@PathVariable UUID id) {
        return ok(permissions.get(id));
    }

    @PutMapping("/api/admin/organizations/{id}/sales-permission")
    public ResponseEntity<ApiResponse<OrganizationSalesPermissions.Permission>> setPermission(
            Authentication authentication, @PathVariable UUID id, @RequestBody(required = false) SetPermission body) {
        if (body == null || body.enabled() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        return ok(permissions.set(id, body.enabled(), UUID.fromString(authentication.getName())));
    }

    @GetMapping("/api/admin/system-status/catalog")
    public ResponseEntity<ApiResponse<Status>> status() {
        return ok(new Status("catalog", List.of(
                new Check("POSTER_STORAGE", configured("ticketbox.cloudinary.cloud-name", "ticketbox.cloudinary.api-key",
                        "ticketbox.cloudinary.api-secret")),
                new Check("ARTIST_BIO_AI", configured("ticketbox.ai.api-key")))));
    }

    @ExceptionHandler(BusinessSettings.Rejected.class)
    public ResponseEntity<ApiResponse<Void>> rejected(BusinessSettings.Rejected rejected) {
        var d = rejected.definition();
        return ResponseEntity.badRequest().body(ApiResponse.error(400, "error.settings.invalid-link",
                Map.of("field", d.key(), "rule", d.unit(), "maxLength", String.valueOf(d.maxLength()))));
    }

    private String configured(String... properties) {
        for (String property : properties) {
            String value = environment.getProperty(property);
            if (value == null || value.isBlank()) return "NOT_CONFIGURED";
        }
        return "OK";
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(body));
    }
}
