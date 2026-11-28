import { apiCommand, apiGet } from './client';
import type { UsdRate } from './sales';

export type UsdRateEntry = UsdRate & { id: string; createdAt: string };
export type UsdRateHistory = { current?: UsdRate | null; history: UsdRateEntry[] };

const path = '/api/admin/exchange-rates/usd';

/** Platform administrators only. */
export function getUsdRateHistory(signal?: AbortSignal) {
  return apiGet<UsdRateHistory>(path, signal);
}

export function setUsdRate(vndPerUsd: number, effectiveFrom: string) {
  return apiCommand<UsdRateHistory>('POST', path, { vndPerUsd, effectiveFrom });
}
