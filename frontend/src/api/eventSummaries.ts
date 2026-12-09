import { publicGet } from './client';
import type { ConcertTranslations } from './concerts';

export type EventSummary = {
  id: string;
  title: string;
  translations?: ConcertTranslations;
  posterUrl: string | null;
  segment?: string | null;
  primaryGenre?: string | null;
};

/** The most ids the endpoint accepts in one call. */
export const eventSummariesMaxIds = 50;

/** Public poster and title lookup for a list of events (orders, tickets, transfers). */
export async function getEventSummaries(ids: string[], signal?: AbortSignal) {
  const distinct = [...new Set(ids.filter(Boolean))];
  const chunks: string[][] = [];
  for (let i = 0; i < distinct.length; i += eventSummariesMaxIds)
    chunks.push(distinct.slice(i, i + eventSummariesMaxIds));
  const responses = await Promise.all(
    chunks.map((chunk) =>
      publicGet<EventSummary[]>(
        '/api/v2/events/summaries?ids=' + chunk.map(encodeURIComponent).join(','),
        signal,
      ),
    ),
  );
  return responses.flat();
}
