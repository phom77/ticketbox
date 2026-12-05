import { formatDay } from '../date/dateMath';
import { formatLanguage } from '../../i18n';

export type DateRange = { from: string; to: string };

/** A short range label such as "Nov 6 – Dec 5, 2026", for a control that stands for the range. */
export function formatDateRange(range: DateRange, locale = formatLanguage()) {
  const start = formatDay(range.from, locale, { day: 'numeric', month: 'short' });
  const end = formatDay(range.to, locale, { day: 'numeric', month: 'short', year: 'numeric' });
  return range.from === range.to ? end : `${start} – ${end}`;
}
