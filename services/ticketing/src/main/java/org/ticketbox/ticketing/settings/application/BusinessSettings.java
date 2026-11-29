package org.ticketbox.ticketing.settings.application;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.ticketing.settings.application.port.BusinessSettingStore;
import org.ticketbox.ticketing.settings.application.port.BusinessSettingStore.Stored;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Business values an administrator can change without a redeploy. Each read resolves the stored
 * value, or else the configured default, from a snapshot that is at most {@link #CACHE_TTL_NANOS}
 * old. A save evicts the snapshot of this instance; other instances catch up within the TTL.
 */
@Service
public class BusinessSettings {
    static final long CACHE_TTL_NANOS = Duration.ofSeconds(30).toNanos();

    public static final String ORDER_UNPAID_EXPIRY = "order.unpaidExpiry";
    public static final String QUEUE_SHOPPING_SESSION = "queue.shoppingSession";
    public static final String QUEUE_OPEN_BEFORE = "queue.openBefore";
    public static final String QUEUE_ADMISSION_CAPACITY = "queue.admissionCapacity";
    public static final String QUEUE_GLOBAL_ADMISSION_CAPACITY = "queue.globalAdmissionCapacity";
    public static final String REFUNDS_ESCALATION_DAYS = "refunds.escalationDays";

    public record Definition(String key, String unit, long min, long max, long fallback) {}

    public record Entry(String key, long value, long defaultValue, String unit, long min, long max,
                        UUID updatedBy, OffsetDateTime updatedAt) {}

    /** A rejected value: carries the field and the allowed range for the response. */
    public static class Rejected extends RuntimeException {
        private final transient Definition definition;

        Rejected(Definition definition) {
            super("Value outside " + definition.min() + ".." + definition.max() + " " + definition.unit());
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
    private final Duration configuredUnpaidExpiry;
    private final Duration configuredShoppingSession;
    private final Duration configuredOpenBefore;

    public BusinessSettings(
            BusinessSettingStore store,
            @Value("${ticketbox.orders.unpaid-expiry:PT15M}") Duration unpaidExpiry,
            @Value("${ticketbox.queue.shopping-session-ttl:PT10M}") Duration shoppingSession,
            @Value("${ticketbox.queue.waiting-room-open-before:PT1H}") Duration openBefore,
            @Value("${ticketbox.queue.admission-capacity:8}") int admissionCapacity,
            @Value("${ticketbox.queue.global-admission-capacity:32}") int globalAdmissionCapacity) {
        this.store = store;
        // Unsaved values apply the configured duration exactly; the listed default is rounded up to the unit.
        this.configuredUnpaidExpiry = unpaidExpiry;
        this.configuredShoppingSession = shoppingSession;
        this.configuredOpenBefore = openBefore;
        define(new Definition(ORDER_UNPAID_EXPIRY, "minutes", 5, 60, ceil(unpaidExpiry, Duration.ofMinutes(1))));
        define(new Definition(QUEUE_SHOPPING_SESSION, "minutes", 5, 30, ceil(shoppingSession, Duration.ofMinutes(1))));
        define(new Definition(QUEUE_OPEN_BEFORE, "hours", 0, 24, ceil(openBefore, Duration.ofHours(1))));
        define(new Definition(QUEUE_ADMISSION_CAPACITY, "people", 1, 500, admissionCapacity));
        define(new Definition(QUEUE_GLOBAL_ADMISSION_CAPACITY, "people", 1, 5000, globalAdmissionCapacity));
        define(new Definition(REFUNDS_ESCALATION_DAYS, "days", 1, 30, 3));
    }

    private void define(Definition definition) {
        definitions.put(definition.key(), definition);
    }

    public Duration unpaidOrderExpiry() {
        return duration(ORDER_UNPAID_EXPIRY, Duration.ofMinutes(1), configuredUnpaidExpiry);
    }

    public Duration shoppingSession() {
        return duration(QUEUE_SHOPPING_SESSION, Duration.ofMinutes(1), configuredShoppingSession);
    }

    public Duration waitingRoomOpenBefore() {
        return duration(QUEUE_OPEN_BEFORE, Duration.ofHours(1), configuredOpenBefore);
    }

    private Duration duration(String key, Duration unit, Duration configured) {
        Stored stored = load(false).values().get(key);
        return stored == null ? configured : unit.multipliedBy(stored.value());
    }

    private static long ceil(Duration value, Duration unit) {
        long units = value.dividedBy(unit);
        return unit.multipliedBy(units).compareTo(value) < 0 ? units + 1 : units;
    }

    public int admissionCapacity() {
        return (int) value(QUEUE_ADMISSION_CAPACITY);
    }

    public int globalAdmissionCapacity() {
        return (int) value(QUEUE_GLOBAL_ADMISSION_CAPACITY);
    }

    public int refundEscalationDays() {
        return (int) value(REFUNDS_ESCALATION_DAYS);
    }

    @Transactional(readOnly = true)
    public List<Entry> list() {
        var stored = load(true).values();
        return definitions.values().stream().map(d -> entry(d, stored.get(d.key()))).toList();
    }

    /** Returns empty for an unknown key; throws {@link Rejected} for a value outside the range. */
    @Transactional
    public java.util.Optional<Entry> update(String key, Object requested, UUID actor) {
        Definition definition = definitions.get(key);
        if (definition == null) return java.util.Optional.empty();
        if (!(requested instanceof Integer || requested instanceof Long)) throw new Rejected(definition);
        long value = ((Number) requested).longValue();
        if (value < definition.min() || value > definition.max()) throw new Rejected(definition);
        store.save(key, value, actor);
        snapshot = null;
        return java.util.Optional.of(entry(definition, load(true).values().get(key)));
    }

    private long value(String key) {
        Stored stored = load(false).values().get(key);
        return stored == null ? definitions.get(key).fallback() : stored.value();
    }

    private Entry entry(Definition d, Stored stored) {
        return new Entry(d.key(), stored == null ? d.fallback() : stored.value(), d.fallback(), d.unit(),
                d.min(), d.max(), stored == null ? null : stored.updatedBy(),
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
            // Keep serving the last known values (or the defaults) while the database is unreachable.
            if (fresh) throw unavailable;
            current = new Snapshot(current == null ? Map.of() : current.values(), now);
            snapshot = current;
        }
        return current;
    }
}
