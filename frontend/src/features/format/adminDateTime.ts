import { dateFormatter } from '../../data/formatters';

/** Admin screens show every time in Vietnam time; name the zone once per page, not on every value. */
export const ADMIN_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const dateTime = dateFormatter({
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: ADMIN_TIME_ZONE,
});
const date = dateFormatter({ dateStyle: 'medium', timeZone: ADMIN_TIME_ZONE });

type Instant = string | number | Date | null | undefined;

function toDate(value: Instant) {
  if (value === null || value === undefined || value === '') return null;
  const result = value instanceof Date ? value : new Date(value);
  return Number.isNaN(result.getTime()) ? null : result;
}

/** "Nov 26, 2026, 10:19 PM" (English). Returns a dash for a missing or invalid value. */
export function formatAdminDateTime(value: Instant) {
  const result = toDate(value);
  return result ? dateTime.format(result) : '—';
}

/** "Nov 26, 2026" (English). */
export function formatAdminDate(value: Instant) {
  const result = toDate(value);
  return result ? date.format(result) : '—';
}
