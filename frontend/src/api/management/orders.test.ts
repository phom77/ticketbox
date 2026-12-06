import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { api } from '../client';
import { exportOrganizerOrders, getOrganizerOrderPage } from './orders';

describe('organizer orders client', () => {
  const requests: InternalAxiosRequestConfig[] = [];
  const original = api.defaults.adapter;

  beforeEach(() => {
    requests.length = 0;
    api.defaults.adapter = async (config) => {
      requests.push(config);
      return {
        data:
          config.responseType === 'blob' ? new Blob(['x']) : { code: 200, message: 'ok', data: {} },
        status: 200,
        statusText: 'OK',
        headers: {
          'content-disposition': 'attachment; filename=orders-20261205.csv',
          'x-export-truncated': 'true',
        },
        config,
      };
    };
  });

  afterEach(() => {
    api.defaults.adapter = original;
  });

  it('pages the organizer list with its filters', async () => {
    await getOrganizerOrderPage({ status: 'PAID', from: '2026-12-01', q: 'DH-1' }, 2, 25);
    const url = requests[0].url ?? '';
    expect(url.startsWith('/api/organizer/manage/orders?')).toBe(true);
    for (const part of ['status=PAID', 'from=2026-12-01', 'q=DH-1', 'page=2', 'size=25']) {
      expect(url).toContain(part);
    }
  });

  it('downloads the filtered export with its filename and truncation flag', async () => {
    const file = await exportOrganizerOrders({ concertId: 'c1' });
    expect(requests[0].url).toBe('/api/organizer/manage/orders/export?concertId=c1');
    expect(file.filename).toBe('orders-20261205.csv');
    expect(file.truncated).toBe(true);
  });
});
