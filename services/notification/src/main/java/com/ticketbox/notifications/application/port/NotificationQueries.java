package com.ticketbox.notifications.application.port;

import java.util.Map;
import java.util.UUID;

public interface NotificationQueries {
    Map<String, Object> list(UUID userId, int page, int size);

    /** Admin filters; null values are ignored. Admin rows also carry attempts, last error and reference id. */
    record AdminFilter(String status, String channel, String type, UUID referenceId) {}

    Map<String, Object> listAll(AdminFilter filter, int page, int size);

    long unread(UUID userId);

    Map<String, Object> markRead(UUID notificationId, UUID userId);

    Map<String, Object> retry(UUID notificationId, UUID actorId, UUID actionId);

    java.util.List<Map<String, Object>> orderEmailStatus(UUID orderId);

    Map<String, Object> failedOrderEmails(int page, int size);
}
