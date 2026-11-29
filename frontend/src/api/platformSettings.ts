import { apiGet } from './client';

export type PlatformService = 'catalog' | 'ticketing' | 'payment' | 'notification' | 'identity';
export type PlatformSetting = { key: string; value: string; source: string };
export type PlatformSettings = { service: PlatformService; values: PlatformSetting[] };

/** Read-only, allow-listed, non-secret configuration of one service. Platform administrators only. */
export function getPlatformSettings(service: PlatformService, signal?: AbortSignal) {
  return apiGet<PlatformSettings>(`/api/admin/settings/${service}`, signal);
}
