import { apiGet } from '../client';

export type SellThroughRow = {
  performanceId: string;
  capacity: number;
  sold: number;
  held: number;
  sellThrough: number;
  soldLast7Days: number;
};

export type PaymentCounts = { count: number; amount: number };

export type ProviderHealth = {
  provider: string;
  initiated: PaymentCounts;
  succeeded: PaymentCounts;
  failed: PaymentCounts;
  unknown: PaymentCounts;
  abandoned: PaymentCounts;
};

export type PaymentHealth = {
  from: string;
  to: string;
  timezone: string;
  providers: ProviderHealth[];
};

export type OrganizationStats = {
  organizationId: string;
  liveEvents: number;
  orders: number;
  netSales: number;
};

export type CatalogLifecycle =
  | 'DRAFT'
  | 'IN_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'SCHEDULED'
  | 'ON_SALE'
  | 'SOLD_OUT'
  | 'PAST'
  | 'CANCELLED';

export type CatalogInsightsGroupBy = 'day' | 'week';

export type CatalogSeriesPoint = {
  /** First local date of the bucket (Monday for weeks), YYYY-MM-DD. */
  bucketStart: string;
  eventsCreated: number;
  eventsPublished: number;
  performancesStarting: number;
};

export type CatalogInsights = {
  timezone: string;
  from: string;
  to: string;
  groupBy: 'DAY' | 'WEEK';
  generatedAt: string;
  /** Current snapshot, every state present. */
  eventsByLifecycle: Record<CatalogLifecycle, number>;
  performancesByStatus: Record<CatalogLifecycle, number>;
  totals: {
    events: number;
    performances: number;
    organizationsWithPublishedEvent: number;
    upcomingPerformances: { next7Days: number; next30Days: number };
  };
  /** One point per bucket in the period, zero-filled. */
  series: CatalogSeriesPoint[];
};

// ---- Admin dashboard insights ----

/** At most 100 performances per call. */
export function getSellThrough(performanceIds: string[], signal?: AbortSignal) {
  const params = new URLSearchParams();
  for (const id of performanceIds) params.append('performanceIds', id);
  return apiGet<SellThroughRow[]>(`/api/admin/insights/sell-through?${params}`, signal);
}

export function getPaymentHealth(from: string, to: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ from, to });
  return apiGet<PaymentHealth>(`/api/admin/insights/payment-health?${params}`, signal);
}

/** Event and performance analytics from Catalog. `from` and `to` are inclusive YYYY-MM-DD dates (Asia/Ho_Chi_Minh), at most 366 days. */
export function getCatalogInsights(
  params: { from?: string; to?: string; groupBy?: CatalogInsightsGroupBy } = {},
  signal?: AbortSignal,
) {
  const query = new URLSearchParams();
  if (params.from) query.set('from', params.from);
  if (params.to) query.set('to', params.to);
  if (params.groupBy) query.set('groupBy', params.groupBy);
  return apiGet<CatalogInsights>(`/api/admin/insights/catalog?${query}`, signal);
}

/** Live events now, and orders and net sales (VND) over the last 30 days. */
export function getOrganizationStats(signal?: AbortSignal) {
  return apiGet<OrganizationStats[]>('/api/admin/organizations/stats', signal);
}
