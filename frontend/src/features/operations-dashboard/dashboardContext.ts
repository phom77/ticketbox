import { dateFormatter } from '../../data/formatters';
import { ADMIN_TIME_ZONE } from '../format/adminDateTime';

export const dashboardTime = dateFormatter({
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: ADMIN_TIME_ZONE,
});

export function dashboardConcertPath(
  scope: 'admin' | 'organizer',
  eventId: string,
  performanceId?: string | null,
  step?: 'review',
) {
  const params = new URLSearchParams();
  if (performanceId) params.set('show', performanceId);
  if (step) params.set('step', step);
  return `/${scope}/events/${encodeURIComponent(eventId)}${params.size ? '?' + params : ''}`;
}
