import type {
  OperationsPerformance,
  PerformanceDisruptionInput,
} from '../../api/performanceOperations';
import { formatLanguage } from '../../i18n';
import { formatPerformanceDateTime } from '../organizer/performanceDateTime';

export const namespace = 'performance-operations';
export const roots = '/admin/performance-operations';

export type Action =
  | PerformanceDisruptionInput
  | { kind: 'RESUME'; operationId: string }
  | { kind: 'COMPLETE' };

export const operatingDate = (time: string, performance: OperationsPerformance) =>
  formatPerformanceDateTime(time, performance.timezone, formatLanguage());

export function availabilityLabel(performance: OperationsPerformance) {
  if (performance.status === 'CANCELLED' || performance.status === 'COMPLETED')
    return performance.status;
  if (!performance.ticketingAcknowledged) return 'SYNCING';
  if (performance.salesSuspended) return 'PAUSED';
  const now = Date.now();
  if (now < Date.parse(performance.saleStartAt)) return 'SCHEDULED';
  if (now >= Date.parse(performance.saleEndAt)) return 'SALES_CLOSED';
  return performance.status;
}

export function indexUrl(query: string, page: number, performance?: string) {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (page) params.set('page', String(page + 1));
  if (performance) params.set('performance', performance);
  return roots + (params.size ? '?' + params : '');
}
