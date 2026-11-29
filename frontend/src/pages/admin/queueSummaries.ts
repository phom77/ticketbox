import { getContentRevisionQueue } from '../../api/eventContent';
import { getOperationsReviews } from '../../api/operations';
import { listDisruptionRequests } from '../../api/performanceScheduling';
import { getAdminRefundRequests } from '../../api/refundRequests';
import { getSupportQueue, type SupportQueueKind } from '../../api/supportQueue';
import { supportQueueLabels } from './orderSupportKind';
import { oldestOf } from './queueAge';

/** Refund requests an organizer left waiting longer than this land on the platform queue. */
export const ESCALATION_DAYS = 3;

export type QueueSummary = { count: number; oldest: string | null };

export const supportKinds = Object.keys(supportQueueLabels) as SupportQueueKind[];

export async function loadReleases(signal: AbortSignal): Promise<QueueSummary> {
  const page = await getOperationsReviews({ status: 'SUBMITTED', size: 100 }, signal);
  return {
    count: page.totalElements,
    oldest: oldestOf(
      page.content.map((row) => row.submittedAt),
      page.totalElements,
    ),
  };
}

export async function loadContent(signal: AbortSignal): Promise<QueueSummary> {
  const page = await getContentRevisionQueue('SUBMITTED', 0, signal);
  return {
    count: page.totalElements,
    oldest: oldestOf(
      page.content.map((row) => row.submittedAt),
      page.totalElements,
    ),
  };
}

export async function loadSchedule(signal: AbortSignal): Promise<QueueSummary> {
  const items = await listDisruptionRequests('REQUESTED', signal);
  return {
    count: items.length,
    oldest: oldestOf(
      items.map(({ request }) => request.requestedAt),
      items.length,
    ),
  };
}

export async function loadRefunds(signal: AbortSignal): Promise<QueueSummary> {
  const page = await getAdminRefundRequests(
    { statuses: ['REQUESTED'], olderThanDays: ESCALATION_DAYS, page: 0, size: 100 },
    signal,
  );
  return {
    count: page.totalElements,
    oldest: oldestOf(
      page.content.map((row) => row.createdAt),
      page.totalElements,
    ),
  };
}

export function supportLoader(kind: SupportQueueKind) {
  return async (signal: AbortSignal): Promise<QueueSummary> => {
    const page = await getSupportQueue(kind, 0, signal);
    return {
      count: page.totalElements,
      oldest: oldestOf(
        page.content.map((item) => item.updatedAt),
        page.totalElements,
      ),
    };
  };
}
