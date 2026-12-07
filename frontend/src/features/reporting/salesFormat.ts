import { currency, dateFormatter, numberFormatter } from '../../data/formatters';
import type { SalesGrouping, SalesTrendBucket } from '../../api/sales';

export const integer = numberFormatter();
/** VND as "₫2,000,000" in English and "2.000.000 ₫" in Vietnamese; the glyph comes from the money font stack. */
export const money = currency;
/** USD with the plain "$" sign in both languages. */
export const usd = numberFormatter({
  style: 'currency',
  currency: 'USD',
  currencyDisplay: 'narrowSymbol',
});
const percent = numberFormatter({ maximumFractionDigits: 1 });

export function formatPercent(value: number) {
  return `${percent.format(value)}%`;
}

const day = dateFormatter({ dateStyle: 'medium', timeZone: 'UTC' });
const hour = dateFormatter({ dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const axisDay = dateFormatter({ day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const axisHour = dateFormatter({ hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

/** Bucket starts are wall-clock times in the report's timezone, so they are formatted without conversion. */
function asWallClock(start: string) {
  return new Date(`${start.slice(0, 19)}Z`);
}

/** Axis and tooltip labels for a bucket start such as 2026-12-01 or 2026-12-01T00:00:00. */
export function bucketLabels(start: string, groupBy: SalesGrouping) {
  const at = asWallClock(start.length === 10 ? `${start}T00:00:00` : start);
  return {
    axis: groupBy === 'hour' ? axisHour.format(at) : axisDay.format(at),
    label: groupBy === 'hour' ? hour.format(at) : day.format(at),
  };
}

export type TrendPoint = {
  key: string;
  axis: string;
  label: string;
  tickets: number;
  revenue?: number;
};

export function bucketPoints(buckets: SalesTrendBucket[], groupBy: SalesGrouping): TrendPoint[] {
  return buckets.map((bucket) => ({
    key: bucket.start,
    ...bucketLabels(bucket.start, groupBy),
    tickets: bucket.netTickets,
    revenue: bucket.netSales,
  }));
}

const startFormatters = new Map<string, ReturnType<typeof dateFormatter>>();
/** Start times print in the performance's own zone, or the organization's reporting zone for legacy rows. */
export function startTime(value: string, zone: string) {
  let formatter = startFormatters.get(zone);
  if (!formatter) {
    try {
      formatter = dateFormatter({ dateStyle: 'medium', timeStyle: 'short', timeZone: zone });
    } catch {
      return startTime(value, 'Asia/Ho_Chi_Minh');
    }
    startFormatters.set(zone, formatter);
  }
  return formatter.format(new Date(value));
}
export const allowedGroupings = (days: number): SalesGrouping[] =>
  days <= 7 ? ['hour', 'day', 'week'] : days <= 366 ? ['day', 'week'] : ['week'];
const periodDay = dateFormatter({ dateStyle: 'medium', timeZone: 'UTC' });
export const dayLabel = (value: string) => periodDay.format(new Date(`${value}T00:00:00Z`));
