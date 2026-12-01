package org.ticketbox.catalog.settings.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.ticketbox.catalog.settings.application.port.BusinessSettingStore;
import org.ticketbox.catalog.settings.application.port.SalesPermissionStore;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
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
    void linksAreEmptyUntilSavedThenPublic() {
        assertThat(settings.siteLinks()).isEqualTo(new BusinessSettings.SiteLinks(null, null));
        settings.update(BusinessSettings.SUPPORT_URL, " https://help.example.test/support ", UUID.randomUUID());
        assertThat(settings.siteLinks().supportUrl()).isEqualTo("https://help.example.test/support");
        assertThat(settings.siteLinks().termsUrl()).isNull();
        settings.update(BusinessSettings.SUPPORT_URL, "", UUID.randomUUID());
        assertThat(settings.siteLinks().supportUrl()).isNull();
    }

    @Test
    void rejectsLinksThatAreNotPlainHttps() {
        for (Object bad : new Object[] {"http://example.test", "javascript:alert(1)", "https://user:pw@example.test",
                "not a url", "https:///path", 5, null, "https://example.test/" + "a".repeat(2000)}) {
            assertThatThrownBy(() -> settings.update(BusinessSettings.TERMS_URL, bad, UUID.randomUUID()))
                    .isInstanceOf(BusinessSettings.Rejected.class);
        }
        assertThat(rows).isEmpty();
        assertThat(settings.update("nope", "https://example.test", UUID.randomUUID())).isEmpty();
    }

    @Test
    void salesPermissionAddsToTheDeploymentList() {
        UUID listed = UUID.randomUUID();
        UUID saved = UUID.randomUUID();
        Map<UUID, SalesPermissionStore.Stored> table = new HashMap<>();
        var permissions = new OrganizationSalesPermissions(new SalesPermissionStore() {
            @Override public Optional<Stored> find(UUID id) { return Optional.ofNullable(table.get(id)); }
            @Override public void save(UUID id, boolean enabled, UUID actor) {
                table.put(id, new Stored(enabled, actor, OffsetDateTime.now()));
            }
        }, listed.toString());
        assertThat(permissions.enabled(saved)).isFalse();
        assertThat(permissions.get(listed).effective()).isTrue();
        assertThat(permissions.get(listed).enabled()).isFalse();
        permissions.set(saved, true, UUID.randomUUID());
        assertThat(permissions.enabled(saved)).isTrue();
        permissions.set(saved, false, UUID.randomUUID());
        assertThat(permissions.get(saved).effective()).isFalse();
    }
}
