import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  formatDuration,
  isoDurationSeconds,
  safeHttpUrl,
  splitList,
  truth,
} from './settingsFormat';

describe('settings formatting', () => {
  it('reads ISO durations and milliseconds as human text', () => {
    expect(isoDurationSeconds('PT3M')).toBe(180);
    expect(isoDurationSeconds('PT24H')).toBe(86_400);
    expect(isoDurationSeconds('nonsense')).toBeNull();
    expect(formatDuration('PT3M', 'iso')).toBe('3 minutes');
    expect(formatDuration('PT1H', 'iso')).toBe('1 hour');
    expect(formatDuration('PT24H', 'iso')).toBe('1 day');
    expect(formatDuration('PT90M', 'iso')).toBe('1 hour 30 minutes');
    expect(formatDuration('10000', 'ms')).toBe('10 seconds');
    expect(formatDuration('300000', 'ms')).toBe('5 minutes');
    expect(formatDuration('x', 'ms')).toBeNull();
  });

  it('formats sizes and booleans', () => {
    expect(formatBytes('10MB')).toBe('10 MB');
    expect(formatBytes('big')).toBeNull();
    expect(truth('yes')).toBe('yes');
    expect(truth('not configured')).toBe('no');
    expect(truth('maybe')).toBe('unknown');
    expect(splitList('a, b,,c')).toEqual(['a', 'b', 'c']);
  });

  it('links only http and https addresses', () => {
    expect(safeHttpUrl('https://help.example.com/x')).toBe('https://help.example.com/x');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('')).toBeNull();
    expect(safeHttpUrl(undefined)).toBeNull();
  });
});
