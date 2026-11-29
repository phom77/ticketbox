import { apiGet } from '../client';
import type { ConcertDetail, ConcertStatus, Page } from '../concerts';
import { managementBase } from './scope';
import type { ManagementApiScope } from './scope';

export function getAdminConcerts(
  page = 0,
  size = 20,
  status?: ConcertStatus,
  signal?: AbortSignal,
  scope: ManagementApiScope = 'admin',
  query?: string,
) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (status) params.set('status', status);
  if (query?.trim()) params.set('query', query.trim());
  return apiGet<Page<ConcertDetail>>(`${managementBase(scope)}/concerts?${params}`, signal);
}
