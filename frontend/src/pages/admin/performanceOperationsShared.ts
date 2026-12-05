import type {
  OperationsPerformance,
  PerformanceDisruptionInput,
} from '../../api/performanceOperations';
import { formatLanguage } from '../../i18n';
import { formatPerformanceDateTime } from '../../features/performance/performanceDateTime';

export const namespace = 'performance-operations';
export const roots = '/admin/performance-operations';

export type Action =
  | PerformanceDisruptionInput
  | { kind: 'RESUME'; operationId: string }
  | { kind: 'COMPLETE' };

export const operatingDate = (time: string, performance: OperationsPerformance) =>
  formatPerformanceDateTime(time, performance.timezone, formatLanguage());

/** The label comes from the Catalog badges, which age with the server clock. */
export function availabilityLabel(performance: OperationsPerformance) {
  if (performance.lifecycle === 'CANCELLED') return 'CANCELLED';
  if (performance.lifecycle === 'ENDED') return 'COMPLETED';
  if (!performance.ticketingAcknowledged) return 'SYNCING';
  if (performance.salesSuspended) return 'PAUSED';
  if (performance.sales === 'NOT_ON_SALE') return 'SCHEDULED';
  return performance.sales;
}

export function indexUrl(query: string, page: number, performance?: string) {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  if (page) params.set('page', String(page + 1));
  if (performance) params.set('performance', performance);
  return roots + (params.size ? '?' + params : '');
}
