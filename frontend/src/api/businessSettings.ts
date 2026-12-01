import { apiCommand, apiGet, publicGet } from './client';

export type BusinessSettingsService = 'ticketing' | 'notification' | 'catalog';
export type SystemStatusService = 'identity' | 'catalog' | 'notification' | 'payment';
export type CheckState = 'OK' | 'NOT_CONFIGURED' | 'DEGRADED';

/** One editable setting. Numeric settings carry min and max; text settings carry a rule and maxLength. */
export type BusinessSetting = {
  key: string;
  value: number | string;
  default: number | string;
  unit?: string;
  min?: number;
  max?: number;
  rule?: string;
  maxLength?: number;
  updatedBy?: string | null;
  updatedAt?: string | null;
};
export type SystemCheck = { code: string; state: CheckState };
export type SystemStatus = { service: SystemStatusService; checks: SystemCheck[] };
export type SiteSettings = { supportUrl: string | null; termsUrl: string | null };
export type SalesPermission = {
  organizationId: string;
  enabled: boolean;
  effective: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
};

/** Platform administrators only. */
export function getBusinessSettings(service: BusinessSettingsService, signal?: AbortSignal) {
  return apiGet<BusinessSetting[]>(`/api/admin/business-settings/${service}`, signal);
}

/** A rejected value returns 400 with details { field, min, max, unit } or { field, rule, maxLength }. */
export function saveBusinessSetting(
  service: BusinessSettingsService,
  key: string,
  value: number | string,
) {
  return apiCommand<BusinessSetting>(
    'PUT',
    `/api/admin/business-settings/${service}/${encodeURIComponent(key)}`,
    { value },
  );
}

export function getSystemStatus(service: SystemStatusService, signal?: AbortSignal) {
  return apiGet<SystemStatus>(`/api/admin/system-status/${service}`, signal);
}

/** Public support and terms links for the buyer web; a missing link is null. */
export function getSiteSettings(signal?: AbortSignal) {
  return publicGet<SiteSettings>('/api/catalog/site-settings', signal);
}

export function getSalesPermission(organizationId: string, signal?: AbortSignal) {
  return apiGet<SalesPermission>(
    `/api/admin/organizations/${organizationId}/sales-permission`,
    signal,
  );
}

export function setSalesPermission(organizationId: string, enabled: boolean) {
  return apiCommand<SalesPermission>(
    'PUT',
    `/api/admin/organizations/${organizationId}/sales-permission`,
    { enabled },
  );
}
