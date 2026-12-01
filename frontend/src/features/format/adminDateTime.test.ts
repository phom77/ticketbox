import { describe, expect, it } from 'vitest';
import { formatAdminDate, formatAdminDateTime } from './adminDateTime';

describe('admin date formatting', () => {
  it('shows tables in Vietnam time, spelled out', () => {
    expect(formatAdminDateTime('2026-11-26T15:19:00Z')).toBe('Nov 26, 2026, 10:19 PM');
    expect(formatAdminDate('2026-11-26T20:00:00Z')).toBe('Nov 27, 2026');
  });

  it('shows a dash for missing or invalid values', () => {
    expect(formatAdminDateTime(null)).toBe('—');
    expect(formatAdminDateTime('nope')).toBe('—');
  });
});
