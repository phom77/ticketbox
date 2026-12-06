import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { api } from './client';
import { getSalesEventProgress, getSalesSummary, getUsdRate } from './sales';

describe('organizer sales client', () => {
  const requests: InternalAxiosRequestConfig[] = [];
  const original = api.defaults.adapter;

  beforeEach(() => {
    requests.length = 0;
    api.defaults.adapter = async (config) => {
      requests.push(config);
      return {
        data: { code: 200, message: 'ok', data: [] },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };
  });

  afterEach(() => {
    api.defaults.adapter = original;
  });

  it('asks for the previous period only when requested', async () => {
    await getSalesSummary({ from: '2026-12-01', to: '2026-12-07' });
    await getSalesSummary({ from: '2026-12-01', to: '2026-12-07' }, undefined, {
      compare: 'previous',
    });
    expect(requests[0].url).not.toContain('compare');
    expect(requests[1].url).toContain('compare=previous');
  });

  it('sends event ids as one comma list, at most 100, and skips empty requests', async () => {
    await getSalesEventProgress(['a', 'b']);
    expect(requests[0].url).toBe('/api/organizer/sales/events/progress?eventIds=a%2Cb');
    await getSalesEventProgress(Array.from({ length: 120 }, (_, i) => String(i)));
    expect(
      decodeURIComponent(requests[1].url ?? '')
        .split('=')[1]
        .split(','),
    ).toHaveLength(100);
    expect(await getSalesEventProgress([])).toEqual([]);
    expect(requests).toHaveLength(2);
  });

  it('treats an answer without a rate as no rate', async () => {
    api.defaults.adapter = async (config) => ({
      // The gateway omits null fields, so "no rate set" arrives as an envelope with no data.
      data: { code: 200, message: 'ok' },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });
    await expect(getUsdRate()).resolves.toBeUndefined();
  });

  it('returns the rate when there is one', async () => {
    api.defaults.adapter = async (config) => ({
      data: { code: 200, message: 'ok', data: { vndPerUsd: 25000, effectiveFrom: '2026-12-01' } },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });
    await expect(getUsdRate()).resolves.toEqual({ vndPerUsd: 25000, effectiveFrom: '2026-12-01' });
  });
});
