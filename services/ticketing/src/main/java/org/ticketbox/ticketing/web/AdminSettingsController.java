package org.ticketbox.ticketing.web;

import org.springframework.core.env.Environment;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.ticketbox.ticketing.payment.application.port.PaymentGatewayClient;

import java.util.List;
import java.util.Map;

/**
 * Read-only, allow-listed view of Ticketing configuration for platform administrators. The Payment
 * service has no user-facing authentication, so its values are read through the existing
 * service-token client behind the same ADMIN and platform-access rules.
 */
@RestController
public class AdminSettingsController {
    private final Environment environment;
    private final PaymentGatewayClient payment;

    public AdminSettingsController(Environment environment, PaymentGatewayClient payment) {
        this.environment = environment;
        this.payment = payment;
    }

    public record Setting(String key, String value, String source) {}

    public record Settings(String service, List<Setting> values) {}

    @GetMapping("/api/admin/settings/ticketing")
    public ResponseEntity<ApiResponse<Settings>> ticketing() {
        var values = List.of(
                new Setting("queue.adaptiveEnabled", text("ticketbox.queue.adaptive-enabled", "false"), "TICKETBOX_QUEUE_ADAPTIVE_ENABLED"),
                new Setting("queue.adaptivePresenceTtl", text("ticketbox.queue.adaptive-presence-ttl", "PT3M"), "TICKETBOX_QUEUE_ADAPTIVE_PRESENCE_TTL"),
                new Setting("queue.waitingPresenceTtl", text("ticketbox.queue.waiting-presence-ttl", "PT1M"), "TICKETBOX_QUEUE_WAITING_PRESENCE_TTL"),
                new Setting("queue.shoppingSessionTtl", text("ticketbox.queue.shopping-session-ttl", "PT10M"), "TICKETBOX_QUEUE_SHOPPING_SESSION_TTL"),
                new Setting("queue.waitingRoomOpenBefore", text("ticketbox.queue.waiting-room-open-before", "PT1H"), "TICKETBOX_QUEUE_WAITING_ROOM_OPEN_BEFORE"),
                new Setting("queue.admissionCapacity", text("ticketbox.queue.admission-capacity", "8"), "TICKETBOX_QUEUE_ADMISSION_CAPACITY"),
                new Setting("queue.globalAdmissionCapacity", text("ticketbox.queue.global-admission-capacity", "32"), "TICKETBOX_QUEUE_GLOBAL_ADMISSION_CAPACITY"),
                new Setting("payment.maxConcurrentCreates", text("ticketbox.payment.max-concurrent-creates", "8"), "PAYMENT_MAX_CONCURRENT_CREATES"),
                new Setting("payment.reconciliationIntervalMs", text("ticketbox.payment.reconciliation-interval-ms", "10000"), "PAYMENT_RECONCILIATION_INTERVAL_MS"),
                new Setting("reminders.intervalMs", text("ticketbox.notifications.reminder.fixed-delay-ms", "300000"), "ticketbox.notifications.reminder.fixed-delay-ms"));
        return noStore(new Settings("ticketing", values));
    }

    @GetMapping("/api/admin/settings/payment")
    public ResponseEntity<ApiResponse<Settings>> payment() {
        var values = payment.settings().stream()
                .map(v -> new Setting(v.get("key"), v.get("value"), v.get("source"))).toList();
        return noStore(new Settings("payment", values));
    }

    private static ResponseEntity<ApiResponse<Settings>> noStore(Settings settings) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(settings));
    }

    private String text(String property, String fallback) {
        String value = environment.getProperty(property);
        return value == null || value.isBlank() ? fallback : value.strip();
    }

}
