import { translate } from '../../i18n';

/** The oldest timestamp among items, or null when the list is incomplete or empty. */
export function oldestOf(values: Array<string | null | undefined>, total: number): string | null {
  const times = values.filter((value): value is string => Boolean(value));
  if (!times.length || times.length < total) return null;
  return times.reduce((oldest, value) => (Date.parse(value) < Date.parse(oldest) ? value : oldest));
}

/** A short age such as "3 days" or "5 hours", for the age of the oldest waiting item. */
export function formatAge(iso: string, now = Date.now()) {
  const hours = Math.max(0, Math.floor((now - Date.parse(iso)) / 3_600_000));
  if (hours < 1) return translate('admin:ops_ageUnderHour');
  if (hours < 48) return translate('admin:ops_ageHours', { count: hours });
  return translate('admin:ops_ageDays', { count: Math.floor(hours / 24) });
}
