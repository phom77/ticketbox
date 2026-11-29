package org.ticketbox.ticketing.settings.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.ticketbox.ticketing.settings.application.port.BusinessSettingStore;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

class BusinessSettingsTest {
    private final Map<String, BusinessSettingStore.Stored> rows = new HashMap<>();
    private final Map<String, Long> audit = new HashMap<>();
    private final BusinessSettingStore store = new BusinessSettingStore() {
        @Override public Map<String, Stored> all() { return Map.copyOf(rows); }
        @Override public void save(String key, long value, UUID actor) {
            rows.put(key, new Stored(value, actor, OffsetDateTime.now()));
            audit.merge(key, 1L, Long::sum);
        }
    };
    private final BusinessSettings settings = new BusinessSettings(store, Duration.ofMinutes(15),
            Duration.ofMinutes(10), Duration.ofHours(1), 8, 32);

    @Test
    void usesConfiguredDefaultsUntilSaved() {
        assertThat(settings.unpaidOrderExpiry()).isEqualTo(Duration.ofMinutes(15));
        assertThat(settings.admissionCapacity()).isEqualTo(8);
        assertThat(settings.refundEscalationDays()).isEqualTo(3);
        assertThat(settings.list()).hasSize(6).allSatisfy(e -> assertThat(e.updatedBy()).isNull());
    }

    @Test
    void savedValueAppliesImmediatelyOnThisInstanceAndIsAudited() {
        UUID admin = UUID.randomUUID();
        assertThat(settings.unpaidOrderExpiry()).isEqualTo(Duration.ofMinutes(15));
        var saved = settings.update(BusinessSettings.ORDER_UNPAID_EXPIRY, 20, admin).orElseThrow();
        assertThat(saved.value()).isEqualTo(20);
        assertThat(saved.defaultValue()).isEqualTo(15);
        assertThat(saved.updatedBy()).isEqualTo(admin);
        assertThat(settings.unpaidOrderExpiry()).isEqualTo(Duration.ofMinutes(20));
        assertThat(audit).containsEntry(BusinessSettings.ORDER_UNPAID_EXPIRY, 1L);
    }

    @Test
    void rejectsOutOfRangeAndNonIntegerValuesWithoutSaving() {
        for (Object bad : new Object[] {0, 501, "8", 2.5, null}) {
            assertThatThrownBy(() -> settings.update(BusinessSettings.QUEUE_ADMISSION_CAPACITY, bad, UUID.randomUUID()))
                    .isInstanceOf(BusinessSettings.Rejected.class);
        }
        assertThat(rows).isEmpty();
        assertThat(settings.admissionCapacity()).isEqualTo(8);
    }

    @Test
    void subUnitConfiguredDurationsApplyExactlyInsteadOfTruncatingToZero() {
        var configured = new BusinessSettings(store, Duration.ofSeconds(90), Duration.ofSeconds(30),
                Duration.ofMinutes(30), 8, 32);
        assertThat(configured.unpaidOrderExpiry()).isEqualTo(Duration.ofSeconds(90));
        assertThat(configured.shoppingSession()).isEqualTo(Duration.ofSeconds(30));
        assertThat(configured.waitingRoomOpenBefore()).isEqualTo(Duration.ofMinutes(30));
        assertThat(configured.list()).extracting(BusinessSettings.Entry::defaultValue).startsWith(2L, 1L, 1L);
    }

    @Test
    void unknownKeyIsEmpty() {
        assertThat(settings.update("nope", 1, UUID.randomUUID())).isEmpty();
    }
}
