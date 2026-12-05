import { useEffect, useState } from 'react';
import type { OrganizationGrant } from '../../api/organizations';
import { getOperationsEvents } from '../../api/operations';
import { getOrganizerRefundRequests } from '../../api/refundRequests';

export type OrganizerNavCounts = { changes?: number; refunds?: number };

/**
 * Waiting counts for the organizer navigation: events with changes requested (EVENTS) and refund requests
 * waiting for an answer (FINANCE). Each loads on its own and a failed one is left out, so navigation never
 * blocks. Counts reset when the organization changes and refresh when `revision` changes (the route).
 */
export function useOrganizerNavCounts(
  organizationId: string | undefined,
  grants: readonly OrganizationGrant[],
  revision?: string,
) {
  const [counts, setCounts] = useState<OrganizerNavCounts>({});
  const events = grants.includes('EVENTS');
  const finance = grants.includes('FINANCE');

  useEffect(() => {
    setCounts({});
  }, [organizationId]);

  useEffect(() => {
    if (!organizationId) return;
    const controller = new AbortController();
    const { signal } = controller;
    const apply = (key: keyof OrganizerNavCounts) => (total: number) => {
      if (!signal.aborted) setCounts((current) => ({ ...current, [key]: total }));
    };
    if (events)
      void getOperationsEvents('organizer', { status: 'CHANGES_REQUESTED', size: 1 }, signal)
        .then((page) => apply('changes')(page.totalElements))
        .catch(() => undefined);
    if (finance)
      void getOrganizerRefundRequests(['REQUESTED'], 0, signal, 1)
        .then((page) => apply('refunds')(page.totalElements))
        .catch(() => undefined);
    return () => controller.abort();
  }, [organizationId, events, finance, revision]);

  return counts;
}
