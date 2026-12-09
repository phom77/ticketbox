import { useEffect, useMemo, useState } from 'react';
import { getEventSummaries } from '../../api/eventSummaries';

/** Poster URL by event id; null when the event has no poster. Lives for the session. */
const posterCache = new Map<string, string | null>();

/** Test helper. */
export function clearPosterCache() {
  posterCache.clear();
}

/**
 * Posters for the events of a list. Distinct ids are fetched in batches and cached by id for the
 * session. A failed lookup yields no poster, so the list stays usable. Aborts on unmount.
 */
export function useEventPosters(eventIds: Array<string | null | undefined>) {
  const key = useMemo(
    () => [...new Set(eventIds.filter((id): id is string => Boolean(id)))].sort().join(','),
    [eventIds],
  );
  const [, setVersion] = useState(0);
  useEffect(() => {
    const missing = key ? key.split(',').filter((id) => !posterCache.has(id)) : [];
    if (!missing.length) return;
    const controller = new AbortController();
    getEventSummaries(missing, controller.signal)
      .then((summaries) => {
        if (controller.signal.aborted) return;
        for (const summary of summaries) posterCache.set(summary.id, summary.posterUrl ?? null);
        // Ids the backend did not return have no poster; do not ask for them again.
        for (const id of missing) if (!posterCache.has(id)) posterCache.set(id, null);
        setVersion((value) => value + 1);
      })
      .catch(() => {
        // The list renders without posters.
      });
    return () => controller.abort();
  }, [key]);
  return (eventId: string | null | undefined) =>
    eventId ? (posterCache.get(eventId) ?? null) : null;
}
