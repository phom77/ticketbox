import { describe, expect, it } from 'vitest';
import { eventBadges } from './eventWorkspaceStatus';

const now = Date.parse('2030-01-10T00:00:00Z');
const base = {
  salesSuspended: false,
  saleStartAt: '2030-01-01T00:00:00Z',
  saleEndAt: '2030-02-01T00:00:00Z',
};

describe('eventBadges', () => {
  it('reads all drafts as a draft that is not on sale', () => {
    expect(eventBadges([{ ...base, status: 'DRAFT' }], now)).toEqual({
      lifecycle: 'DRAFT',
      sales: 'NOT_ON_SALE',
    });
  });
  it('reads an open performance as live and on sale', () => {
    expect(
      eventBadges(
        [
          { ...base, status: 'ON_SALE' },
          { ...base, status: 'DRAFT' },
        ],
        now,
      ),
    ).toEqual({
      lifecycle: 'LIVE',
      sales: 'ON_SALE',
    });
  });
  it('reads a future sale start as scheduled', () => {
    const later = { ...base, saleStartAt: '2030-01-20T00:00:00Z', status: 'ON_SALE' as const };
    expect(eventBadges([later], now)).toEqual({ lifecycle: 'SCHEDULED', sales: 'NOT_ON_SALE' });
  });
  it('reads paused, sold out and ended events', () => {
    expect(eventBadges([{ ...base, status: 'ON_SALE', salesSuspended: true }], now).sales).toBe(
      'NOT_ON_SALE',
    );
    expect(eventBadges([{ ...base, status: 'SOLD_OUT' }], now).sales).toBe('SOLD_OUT');
    expect(eventBadges([{ ...base, status: 'COMPLETED' }], now).lifecycle).toBe('ENDED');
    expect(eventBadges([{ ...base, status: 'CANCELLED' }], now).lifecycle).toBe('CANCELLED');
  });
});
