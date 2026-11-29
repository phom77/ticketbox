import { apiCommand, apiGet } from '../client';
import type { Page } from '../concerts';
import type { NotificationChannel, NotificationItem, NotificationStatus } from '../notifications';

// ---- Admin Notification Operations ----

export type AdminNotificationFilters = {
  status?: NotificationStatus;
  channel?: NotificationChannel;
  type?: string;
  referenceId?: string;
};

export function getAdminNotifications(
  page = 0,
  size = 20,
  signal?: AbortSignal,
  filters: AdminNotificationFilters = {},
) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return apiGet<Page<NotificationItem>>(`/api/admin/notifications?${params}`, signal);
}

export function retryAdminNotification(notificationId: string) {
  return apiCommand<NotificationItem>(
    'post',
    `/api/admin/notifications/${encodeURIComponent(notificationId)}/retry`,
  );
}

export function sendAdminConcertReminder(concertId: string) {
  return apiCommand<{ recipients: number }>(
    'post',
    `/api/admin/concerts/${encodeURIComponent(concertId)}/reminders/send`,
  );
}
