import { apiGet } from '../client';
import type { TicketType } from '../concerts';
import { managementBase } from './scope';
import type { ManagementApiScope } from './scope';

export function getAdminTicketTypes(
  concertId: string,
  signal?: AbortSignal,
  scope: ManagementApiScope = 'admin',
) {
  return apiGet<TicketType[]>(
    `${managementBase(scope)}/concerts/${encodeURIComponent(concertId)}/ticket-types`,
    signal,
  );
}
