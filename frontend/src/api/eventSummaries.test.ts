import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getEventSummaries } from './eventSummaries';

const publicGet = vi.hoisted(() => vi.fn());
vi.mock('./client', () => ({ publicGet }));

const summary = (id: string) => ({
  id,
  title: 'Jazz Night ' + id,
  translations: { en: { title: 'Jazz Night', description: null } },
  posterUrl: 'https://img.example/' + id + '.jpg',
  segment: 'music',
  primaryGenre: 'jazz',
});

describe('getEventSummaries', () => {
  beforeEach(() => publicGet.mockReset());

  it('requests distinct ids in one call', async () => {
    publicGet.mockResolvedValue([summary('a'), summary('b')]);
    const result = await getEventSummaries(['a', 'b', 'a', '']);
    expect(publicGet).toHaveBeenCalledTimes(1);
    expect(publicGet.mock.calls[0][0]).toBe('/api/v2/events/summaries?ids=a,b');
    expect(result.map((entry) => entry.id)).toEqual(['a', 'b']);
  });

  it('chunks more than 50 ids', async () => {
    publicGet.mockImplementation(async (...args: unknown[]) => {
      const path = String(args[0]);
      return path
        .slice(path.indexOf('ids=') + 4)
        .split(',')
        .map((id) => summary(id));
    });
    const ids = Array.from({ length: 120 }, (_, i) => 'e' + i);
    const result = await getEventSummaries(ids);
    expect(publicGet).toHaveBeenCalledTimes(3);
    expect(result).toHaveLength(120);
  });

  it('makes no call without ids', async () => {
    expect(await getEventSummaries([])).toEqual([]);
    expect(publicGet).not.toHaveBeenCalled();
  });
});
