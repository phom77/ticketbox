import { describe, expect, it } from 'vitest';
import { zoneLabel } from './timezones';

describe('zoneLabel', () => {
  it('replaces underscores and appends the UTC offset', () => {
    expect(zoneLabel('Asia/Ho_Chi_Minh')).toBe('Asia/Ho Chi Minh (UTC+07:00)');
  });
  it('falls back to the plain name for an unknown zone', () => {
    expect(zoneLabel('Not/AZone')).toBe('Not/AZone');
  });
});
