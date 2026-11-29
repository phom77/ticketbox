package com.ticketbox.notifications.application;

import com.ticketbox.notifications.application.port.BusinessSettingStore;
import com.ticketbox.notifications.application.port.BusinessSettingStore.Stored;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * The sender identity of outgoing email, editable by platform administrators. Reads come from a snapshot
 * at most 30 seconds old; a save evicts it locally.
 */
@Service
public class BusinessSettings {
    static final long CACHE_TTL_NANOS = Duration.ofSeconds(30).toNanos();
    private static final Pattern EMAIL = Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+$");
    private static final Pattern CONTROL = Pattern.compile("[\\p{Cntrl}<>\"]");

    public static final String SENDER_NAME = "email.senderName";
    public static final String SENDER_ADDRESS = "email.senderAddress";

    public record Definition(String key, String rule, int maxLength, String fallback) {}

    public record Entry(String key, String value, String defaultValue, String rule, int maxLength,
                        UUID updatedBy, OffsetDateTime updatedAt) {}

    /** A rejected value: carries the field and the rule for the response. */
    public static class Rejected extends RuntimeException {
        private final transient Definition definition;

        Rejected(Definition definition) {
            super("Value rejected for " + definition.key());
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
        definitions.put(SENDER_NAME, new Definition(SENDER_NAME, "text", 100, "TicketBox"));
        definitions.put(SENDER_ADDRESS, new Definition(SENDER_ADDRESS, "email", 254, "noreply@ticketbox.vn"));
    }

    public String senderName() {
        return value(SENDER_NAME);
    }

    public String senderAddress() {
        return value(SENDER_ADDRESS);
    }

    @Transactional(readOnly = true)
    public List<Entry> list() {
        var stored = load(true).values();
        return definitions.values().stream().map(d -> entry(d, stored.get(d.key()))).toList();
    }

    /** Returns empty for an unknown key; throws {@link Rejected} for an invalid value. */
    @Transactional
    public Optional<Entry> update(String key, Object requested, UUID actor) {
        Definition definition = definitions.get(key);
        if (definition == null) return Optional.empty();
        if (!(requested instanceof String text)) throw new Rejected(definition);
        String value = text.strip();
        boolean valid = !value.isEmpty() && value.length() <= definition.maxLength()
                && ("email".equals(definition.rule()) ? EMAIL.matcher(value).matches()
                        : !CONTROL.matcher(value).find());
        if (!valid) throw new Rejected(definition);
        store.save(key, value, actor);
        snapshot = null;
        return Optional.of(entry(definition, load(true).values().get(key)));
    }

    private String value(String key) {
        Stored stored = load(false).values().get(key);
        return stored == null ? definitions.get(key).fallback() : stored.value();
    }

    private Entry entry(Definition d, Stored stored) {
        return new Entry(d.key(), stored == null ? d.fallback() : stored.value(), d.fallback(), d.rule(),
                d.maxLength(), stored == null ? null : stored.updatedBy(),
                stored == null ? null : stored.updatedAt());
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
