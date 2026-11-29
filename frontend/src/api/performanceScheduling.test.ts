import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { api, setRequestOrganization } from './client';
import { pauseSales, pauseSalesAsSupport, getSalesStateAsSupport } from './performanceScheduling';

describe('organization header on sales commands', () => {
  const requests: InternalAxiosRequestConfig[] = [];
  const original = api.defaults.adapter;

  beforeEach(() => {
    requests.length = 0;
    setRequestOrganization('org-selected');
    api.defaults.adapter = async (config) => {
      requests.push(config);
      return {
        data: { code: 200, message: 'ok', data: {} },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      };
    };
  });

  afterEach(() => {
    api.defaults.adapter = original;
    setRequestOrganization(null);
  });

  it('sends the selected organization on normal organizer requests', async () => {
    await pauseSales('p1', 'a1', 'Venue issue');
    expect(requests[0].headers.get('X-Organization-Id')).toBe('org-selected');
  });

  it("names the performance's organization on support requests, not the selected one", async () => {
    await pauseSalesAsSupport('p1', 'org-owner', 'a1', 'Venue issue');
    await getSalesStateAsSupport('p1', 'org-owner');
    for (const request of requests) {
      expect(request.headers.get('X-Organization-Id')).toBe('org-owner');
    }
  });

  it('does not leak a support organization into the next normal request', async () => {
    await pauseSalesAsSupport('p1', 'org-owner', 'a1', 'Venue issue');
    await pauseSales('p2', 'a2', 'Venue issue');
    expect(requests[1].headers.get('X-Organization-Id')).toBe('org-selected');
  });
});
