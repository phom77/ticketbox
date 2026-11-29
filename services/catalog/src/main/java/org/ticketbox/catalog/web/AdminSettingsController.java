package org.ticketbox.catalog.web;

import org.springframework.core.env.Environment;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Read-only, allow-listed view of Catalog configuration for platform administrators. Access is the
 * existing {@code /api/admin/**} ADMIN rule plus the platform-access check. Secrets are never listed.
 */
@RestController
public class AdminSettingsController {
    private final Environment environment;

    public AdminSettingsController(Environment environment) {
        this.environment = environment;
    }

    public record Setting(String key, String value, String source) {}

    public record Settings(String service, List<Setting> values) {}

    @GetMapping("/api/admin/settings/catalog")
    public ResponseEntity<ApiResponse<Settings>> settings() {
        String sales = text("ticketbox.performance-sales.organizations", "");
        String publication = sales.isEmpty() ? "none" : "*".equals(sales) ? "all" : sales;
        var values = List.of(
                new Setting("publication.organizations", publication, "TICKETBOX_PERFORMANCE_SALES_ORGANIZATIONS"),
                new Setting("organizer.legacyReadOnly", text("ticketbox.organizer-legacy-read-only", "true"),
                        "TICKETBOX_ORGANIZER_LEGACY_READ_ONLY"),
                new Setting("artistBio.provider", text("ticketbox.ai.provider", "auto"), "ARTIST_BIO_AI_PROVIDER"),
                new Setting("artistBio.providerConfigured", configured("ticketbox.ai.api-key"), "ARTIST_BIO_AI_API_KEY"),
                new Setting("artistBio.model", text("ticketbox.ai.model", "gpt-4o-mini"), "ARTIST_BIO_AI_MODEL"),
                new Setting("artistBio.maxFileSize", text("ticketbox.ai.max-file-size", "10MB"), "ARTIST_BIO_MAX_FILE_SIZE"),
                new Setting("artistBio.maxPages", text("ticketbox.ai.max-pages", "50"), "ARTIST_BIO_MAX_PAGES"),
                new Setting("poster.storageConfigured",
                        configured("ticketbox.cloudinary.cloud-name", "ticketbox.cloudinary.api-key",
                                "ticketbox.cloudinary.api-secret"),
                        "CLOUDINARY_CLOUD_NAME"),
                new Setting("poster.maxFileSize", text("ticketbox.poster.max-file-size", "5MB"), "POSTER_MAX_FILE_SIZE"));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(new Settings("catalog", values)));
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
