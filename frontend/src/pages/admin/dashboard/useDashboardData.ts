import { useMemo } from 'react';
import {
  getCatalogInsights,
  getPaymentHealth,
  type CatalogInsights,
  type PaymentHealth,
} from '../../../api/management/insights';
import { getAdminSalesSummary, type SalesSummary } from '../../../api/sales';
import { presetRange } from '../../../features/reporting/salesPeriod';
import { useAdminResource, type Resource } from '../../../features/workspace/useAdminResource';
import type { DashboardPeriod } from '../../../features/workspace/dashboardPeriod';

const REFRESH_MS = 60_000;

export type Slot<T> = { resource: Resource<T>; retry: () => void };

/**
 * The figures several dashboard cards share, loaded once: the sales summary and payment outcomes follow
 * the period, the catalog snapshot (events by status, upcoming performances) is always current.
 */
export function useDashboardData(period: DashboardPeriod) {
  const range = useMemo(() => presetRange(period), [period]);
  const key = period + range.from + range.to;
  const [summary, retrySummary] = useAdminResource<SalesSummary>(
    (signal) => getAdminSalesSummary(range, signal, { compare: 'previous' }),
    key + ':summary',
    REFRESH_MS,
  );
  const [payments, retryPayments] = useAdminResource<PaymentHealth>(
    (signal) => getPaymentHealth(range.from, range.to, signal),
    key + ':payments',
    REFRESH_MS,
  );
  const [catalog, retryCatalog] = useAdminResource<CatalogInsights>(
    (signal) => getCatalogInsights({ groupBy: 'day' }, signal),
    'catalog',
    REFRESH_MS,
  );
  return {
    range,
    key,
    summary: { resource: summary, retry: retrySummary } as Slot<SalesSummary>,
    payments: { resource: payments, retry: retryPayments } as Slot<PaymentHealth>,
    catalog: { resource: catalog, retry: retryCatalog } as Slot<CatalogInsights>,
  };
}
