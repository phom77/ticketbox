import type { LifecycleStatus, SalesStatus } from '../../components/ui';
import type { ManagedPerformance } from '../../api/performanceManagement';

type Slice = Pick<ManagedPerformance, 'status' | 'salesSuspended' | 'saleStartAt' | 'saleEndAt'>;

/**
 * Lifecycle and sales badges for an event header, derived from its performances: the organizer API has no event-level
 * status, so the badges summarise the dates the organizer is working on.
 */
export function eventBadges(
  performances: Slice[],
  now = Date.now(),
): { lifecycle: LifecycleStatus; sales: SalesStatus } {
  const released = performances.filter((entry) => entry.status !== 'DRAFT');
  if (released.length === 0) return { lifecycle: 'DRAFT', sales: 'NOT_ON_SALE' };
  const open = released.filter(
    (entry) => entry.status !== 'CANCELLED' && entry.status !== 'COMPLETED',
  );
  if (open.length === 0)
    return {
      lifecycle: released.every((entry) => entry.status === 'CANCELLED') ? 'CANCELLED' : 'ENDED',
      sales: 'SALES_CLOSED',
    };
  const selling = (entry: Slice) =>
    entry.status === 'ON_SALE' &&
    !entry.salesSuspended &&
    (!entry.saleStartAt || now >= Date.parse(entry.saleStartAt)) &&
    now < Date.parse(entry.saleEndAt);
  const notStarted = (entry: Slice) =>
    Boolean(entry.saleStartAt) && now < Date.parse(entry.saleStartAt as string);
  const lifecycle: LifecycleStatus = open.every(notStarted) ? 'SCHEDULED' : 'LIVE';
  if (open.some(selling)) return { lifecycle, sales: 'ON_SALE' };
  if (open.every((entry) => entry.status === 'SOLD_OUT')) return { lifecycle, sales: 'SOLD_OUT' };
  if (open.some((entry) => entry.salesSuspended || notStarted(entry)))
    return { lifecycle, sales: 'NOT_ON_SALE' };
  return { lifecycle, sales: 'SALES_CLOSED' };
}
