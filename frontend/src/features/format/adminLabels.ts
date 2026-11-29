import { translate } from '../../i18n';

/** Payment provider as people read it; unknown providers pass through unchanged. */
export function paymentProviderLabel(provider: string | null | undefined) {
  if (!provider) return '—';
  return translate(`admin:provider_${provider}`, { defaultValue: provider });
}

/** Notification event type as a readable name; unknown types pass through unchanged. */
export function notificationTypeLabel(eventType: string) {
  return translate(`admin:notif_type_${eventType}`, { defaultValue: eventType });
}

export function notificationChannelLabel(channel: string) {
  return translate(`admin:notif_channel_${channel}`, { defaultValue: channel });
}
