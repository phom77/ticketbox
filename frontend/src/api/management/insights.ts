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

/** Live events now, and orders and net sales (VND) over the last 30 days. */
export function getOrganizationStats(signal?: AbortSignal) {
  return apiGet<OrganizationStats[]>('/api/admin/organizations/stats', signal);
}
