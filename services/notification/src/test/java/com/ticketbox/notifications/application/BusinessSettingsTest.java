package com.ticketbox.notifications.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.ticketbox.notifications.application.port.BusinessSettingStore;

import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

class BusinessSettingsTest {
    private final Map<String, BusinessSettingStore.Stored> rows = new HashMap<>();
    private final BusinessSettings settings = new BusinessSettings(new BusinessSettingStore() {
        @Override public Map<String, Stored> all() { return Map.copyOf(rows); }
        @Override public void save(String key, String value, UUID actor) {
            rows.put(key, new Stored(value, actor, OffsetDateTime.now()));
        }
    });

    @Test
    void usesBuiltInSenderUntilSaved() {
        assertThat(settings.senderName()).isEqualTo("TicketBox");
        assertThat(settings.senderAddress()).isEqualTo("noreply@ticketbox.vn");
        settings.update(BusinessSettings.SENDER_NAME, "  Concert Desk ", UUID.randomUUID());
        settings.update(BusinessSettings.SENDER_ADDRESS, "tickets@example.test", UUID.randomUUID());
        assertThat(settings.senderName()).isEqualTo("Concert Desk");
        assertThat(settings.senderAddress()).isEqualTo("tickets@example.test");
    }

    @Test
    void rejectsInvalidAddressesAndHeaderInjection() {
        for (Object bad : new Object[] {"nope", "a@b", "a b@example.test", "x@example.test\r\nBcc: y@example.test", "", 3, null}) {
            assertThatThrownBy(() -> settings.update(BusinessSettings.SENDER_ADDRESS, bad, UUID.randomUUID()))
                    .isInstanceOf(BusinessSettings.Rejected.class);
        }
        assertThatThrownBy(() -> settings.update(BusinessSettings.SENDER_NAME, "Evil\nBcc: x", UUID.randomUUID()))
                .isInstanceOf(BusinessSettings.Rejected.class);
        assertThat(rows).isEmpty();
    }
}
