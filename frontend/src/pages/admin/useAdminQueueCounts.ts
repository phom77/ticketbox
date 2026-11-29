import { useEffect, useState } from 'react';
import {
  loadContent,
  loadRefunds,
  loadReleases,
  loadSchedule,
  supportKinds,
  supportLoader,
} from './queueSummaries';

export type AdminQueueCounts = { review?: number; support?: number; refunds?: number };

const supportLoaders = supportKinds.map(supportLoader);

/**
 * Waiting counts for the admin navigation. Each queue loads independently and a failed one is
 * left out, so the sidebar never blocks on a slow service.
 */
export function useAdminQueueCounts(enabled = true, revision?: string) {
  const [counts, setCounts] = useState<AdminQueueCounts>({});
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    const sum = async (loaders: Array<typeof loadReleases>) => {
      const results = await Promise.allSettled(loaders.map((load) => load(signal)));
      if (results.some((result) => result.status === 'rejected')) return undefined;
      return results.reduce(
        (total, result) => total + (result.status === 'fulfilled' ? result.value.count : 0),
        0,
      );
    };
    const apply = (key: keyof AdminQueueCounts) => (value: number | undefined) => {
      if (!signal.aborted && value !== undefined)
        setCounts((current) => ({ ...current, [key]: value }));
    };
    void sum([loadReleases, loadContent, loadSchedule]).then(apply('review'), () => undefined);
    void sum(supportLoaders).then(apply('support'), () => undefined);
    void sum([loadRefunds]).then(apply('refunds'), () => undefined);
    return () => controller.abort();
  }, [enabled, revision]);
  return counts;
}
