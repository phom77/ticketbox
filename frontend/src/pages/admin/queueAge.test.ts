import { describe, expect, it } from 'vitest';
import { formatAge, oldestOf } from './queueAge';

describe('queue age', () => {
  const now = Date.parse('2026-11-29T12:00:00Z');

  it('names the age in hours below two days and days above', () => {
    expect(formatAge('2026-11-29T11:30:00Z', now)).toBe('under 1 hour');
    expect(formatAge('2026-11-29T07:00:00Z', now)).toBe('5 hours');
    expect(formatAge('2026-11-26T12:00:00Z', now)).toBe('3 days');
  });

  it('finds the oldest item only when every item is listed', () => {
    const times = ['2026-11-28T00:00:00Z', '2026-11-20T00:00:00Z'];
    expect(oldestOf(times, 2)).toBe('2026-11-20T00:00:00Z');
    expect(oldestOf(times, 5)).toBeNull();
    expect(oldestOf([], 0)).toBeNull();
  });
});
