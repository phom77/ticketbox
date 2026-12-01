import { api, apiGet, ApiClientError, type ApiCommandResult } from './client';
import type { Page } from './concerts';

export type NotificationStatus = 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED';
export type NotificationChannel = 'APP' | 'EMAIL';

export type NotificationItem = {
  id: string;
  channel: NotificationChannel;
  eventType: string;
  subject: string;
  body: string;
  status: NotificationStatus;
  sentAt: string | null;
  readAt: string | null;
  read: boolean;
  createdAt: string;
  /** Admin list only. */
  attempts?: number;
  lastError?: string | null;
  referenceId?: string | null;
};

export function getNotifications(page = 0, size = 20, signal?: AbortSignal) {
  return apiGet<Page<NotificationItem>>(`/api/notifications?page=${page}&size=${size}`, signal);
}

export function getUnreadNotificationCount(signal?: AbortSignal) {
  return apiGet<{ count: number }>('/api/notifications/unread-count', signal);
}

export function markNotificationRead(notificationId: string, signal?: AbortSignal) {
  return api.patch<unknown, ApiCommandResult<NotificationItem>>(
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
    undefined,
    { signal, preserveEnvelope: true },
  );
}

export function isNotificationAccessDenied(error: unknown) {
  return error instanceof ApiClientError && (error.status === 401 || error.status === 403);
}
