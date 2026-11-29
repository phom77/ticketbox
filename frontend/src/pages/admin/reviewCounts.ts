import { useEffect, useState } from 'react';
import { getContentRevisionQueue } from '../../api/eventContent';
import { getOperationsReviews } from '../../api/operations';
import { listDisruptionRequests } from '../../api/performanceScheduling';

export type ReviewCounts = { releases?: number; content?: number; schedule?: number };

/** Waiting counts for the three review tabs; a failed count is simply left out. */
export function useReviewCounts(revision: number) {
  const [counts, setCounts] = useState<ReviewCounts>({});
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const set = (key: keyof ReviewCounts) => (value: number) => {
      if (!signal.aborted) setCounts((current) => ({ ...current, [key]: value }));
    };
    getOperationsReviews({ status: 'SUBMITTED', size: 1 }, signal)
      .then((page) => set('releases')(page.totalElements))
      .catch(() => undefined);
    getContentRevisionQueue('SUBMITTED', 0, signal)
      .then((page) => set('content')(page.totalElements))
      .catch(() => undefined);
    listDisruptionRequests('REQUESTED', signal)
      .then((items) => set('schedule')(items.length))
      .catch(() => undefined);
    return () => controller.abort();
  }, [revision]);
  return counts;
}
