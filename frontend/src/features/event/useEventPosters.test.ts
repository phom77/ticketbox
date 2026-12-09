import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPosterCache, useEventPosters } from './useEventPosters';

const getEventSummaries = vi.hoisted(() => vi.fn());
vi.mock('../../api/eventSummaries', () => ({ getEventSummaries }));

describe('useEventPosters', () => {
  beforeEach(() => {
    clearPosterCache();
    getEventSummaries.mockReset();
  });

  it('fetches distinct ids once and caches them', async () => {
    getEventSummaries.mockResolvedValue([
      { id: 'a', title: 'A', posterUrl: 'https://img.example/a.jpg' },
      { id: 'b', title: 'B', posterUrl: null },
    ]);
    const { result, rerender } = renderHook(({ ids }) => useEventPosters(ids), {
      initialProps: { ids: ['a', 'b', 'a', null] as Array<string | null> },
    });
    await waitFor(() => expect(result.current('a')).toBe('https://img.example/a.jpg'));
    expect(result.current('b')).toBeNull();
    expect(getEventSummaries.mock.calls[0][0]).toEqual(['a', 'b']);
    rerender({ ids: ['b', 'a'] });
    expect(getEventSummaries).toHaveBeenCalledTimes(1);
  });

  it('tolerates failure', async () => {
    getEventSummaries.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => useEventPosters(['x']));
    await waitFor(() => expect(getEventSummaries).toHaveBeenCalled());
    expect(result.current('x')).toBeNull();
  });

  it('aborts on unmount', async () => {
    let signal: AbortSignal | undefined;
    getEventSummaries.mockImplementation((_ids: string[], s: AbortSignal) => {
      signal = s;
      return new Promise(() => {});
    });
    const { unmount } = renderHook(() => useEventPosters(['y']));
    await waitFor(() => expect(signal).toBeDefined());
    unmount();
    expect(signal?.aborted).toBe(true);
  });
});
