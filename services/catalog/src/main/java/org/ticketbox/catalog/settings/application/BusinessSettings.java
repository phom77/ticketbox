package org.ticketbox.catalog.settings.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.catalog.settings.application.port.BusinessSettingStore;
import org.ticketbox.catalog.settings.application.port.BusinessSettingStore.Stored;

import java.net.URI;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Catalog business values an administrator can change without a redeploy: the support and terms links
 * the buyer web shows. Reads come from a snapshot at most 30 seconds old; a save evicts it locally.
 */
@Service
public class BusinessSettings {
    static final long CACHE_TTL_NANOS = Duration.ofSeconds(30).toNanos();
    static final int MAX_URL_LENGTH = 2000;

    public static final String SUPPORT_URL = "site.supportUrl";
    public static final String TERMS_URL = "site.termsUrl";

    public record Definition(String key, String unit, int maxLength) {}

    public record Entry(String key, String value, String defaultValue, String unit, int maxLength,
                        UUID updatedBy, OffsetDateTime updatedAt) {}

    public record SiteLinks(String supportUrl, String termsUrl) {}

    /** A rejected value: carries the field and the rule for the response. */
    public static class Rejected extends RuntimeException {
        private final transient Definition definition;

        Rejected(Definition definition) {
            super("Enter an https link of at most " + definition.maxLength() + " characters");
            this.definition = definition;
        }

        public Definition definition() {
            return definition;
        }
    }

    private record Snapshot(Map<String, Stored> values, long loadedAt) {}

    private final BusinessSettingStore store;
    private final Map<String, Definition> definitions = new LinkedHashMap<>();
    private volatile Snapshot snapshot;

    public BusinessSettings(BusinessSettingStore store) {
        this.store = store;
        definitions.put(SUPPORT_URL, new Definition(SUPPORT_URL, "https-url", MAX_URL_LENGTH));
        definitions.put(TERMS_URL, new Definition(TERMS_URL, "https-url", MAX_URL_LENGTH));
    }

    /** The links for the buyer web; a blank value means none is set. */
    public SiteLinks siteLinks() {
        var values = load(false).values();
        return new SiteLinks(link(values.get(SUPPORT_URL)), link(values.get(TERMS_URL)));
    }

    @Transactional(readOnly = true)
    public List<Entry> list() {
        var stored = load(true).values();
        return definitions.values().stream().map(d -> entry(d, stored.get(d.key()))).toList();
    }

    /** Returns empty for an unknown key. A blank value clears the link; anything else must be an https URL. */
    @Transactional
    public Optional<Entry> update(String key, Object requested, UUID actor) {
        Definition definition = definitions.get(key);
        if (definition == null) return Optional.empty();
        if (!(requested instanceof String text)) throw new Rejected(definition);
        String value = text.strip();
        if (!value.isEmpty() && !validHttps(value)) throw new Rejected(definition);
        store.save(key, value, actor);
        snapshot = null;
        return Optional.of(entry(definition, load(true).values().get(key)));
    }

    static boolean validHttps(String value) {
        if (value.length() > MAX_URL_LENGTH) return false;
        try {
            URI uri = new URI(value);
            return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null;
        } catch (java.net.URISyntaxException invalid) {
            return false;
        }
    }

    private static String link(Stored stored) {
        return stored == null || stored.value().isBlank() ? null : stored.value();
    }

    private Entry entry(Definition d, Stored stored) {
        return new Entry(d.key(), stored == null ? "" : stored.value(), "", d.unit(), d.maxLength(),
                stored == null ? null : stored.updatedBy(), stored == null ? null : stored.updatedAt());
    }

    private Snapshot load(boolean fresh) {
        Snapshot current = snapshot;
        long now = System.nanoTime();
        if (!fresh && current != null && now - current.loadedAt() < CACHE_TTL_NANOS) return current;
        try {
            current = new Snapshot(store.all(), now);
            snapshot = current;
        } catch (RuntimeException unavailable) {
            if (fresh) throw unavailable;
            current = new Snapshot(current == null ? Map.of() : current.values(), now);
            snapshot = current;
        }
        return current;
    }
}
