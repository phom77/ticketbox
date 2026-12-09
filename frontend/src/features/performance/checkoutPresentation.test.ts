import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '../../api/orders';

vi.mock('../../api/performances', () => ({ getEvent: vi.fn() }));
import { getEvent } from '../../api/performances';
import { checkoutSummaryLines, loadOrderEventInfo, seatDescription } from './checkoutPresentation';

const order = {
  id: 'o1',
  concertId: 'c1',
  concertTitle: 'Night',
  performanceId: 'p1',
  performanceStartsAt: '2026-12-20T13:00:00Z',
  eventId: 'e1',
  currency: 'VND',
  items: [
    {
      id: 'i1',
      ticketTypeId: 't1',
      ticketTypeName: 'VIP',
      quantity: 2,
      unitPrice: 1_000_000,
      subtotal: 2_000_000,
      sectionLabel: 'A',
      rowLabel: null,
      seatLabel: null,
    },
  ],
} as unknown as Order;

describe('checkoutSummaryLines', () => {
  it('turns order items into lines with the all-in subtotal and no fee lines', () => {
    const lines = checkoutSummaryLines({ order });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ label: 'VIP', quantity: 2, amount: 2_000_000 });
    expect(String(lines[0].detail)).toContain('A');
  });

  it('builds lines from the selection before an order exists', () => {
    const lines = checkoutSummaryLines({
      selection: [{ id: 's', name: 'GA', price: 500_000, quantity: 1, currency: 'VND' }],
    });
    expect(lines).toEqual([
      { id: 's', label: 'GA', quantity: 1, detail: undefined, amount: 500_000 },
    ]);
  });
});

describe('seatDescription', () => {
  it('leaves out a section named like the ticket type and keeps the seat', () => {
    expect(seatDescription({ sectionLabel: 'Standing', ticketTypeName: 'standing ' })).toBe('');
    expect(
      seatDescription({
        sectionLabel: 'Seated',
        ticketTypeName: 'Seated',
        rowLabel: 'A',
        seatLabel: '8',
      }),
    ).not.toContain('Seated');
    expect(seatDescription({ sectionLabel: 'Balcony', ticketTypeName: 'VIP' })).toBe('Balcony');
  });
});

describe('loadOrderEventInfo', () => {
  beforeEach(() => vi.mocked(getEvent).mockReset());

  it('returns the event poster and its refund policy', async () => {
    vi.mocked(getEvent).mockResolvedValue({
      posterUrl: 'https://img.test/p.jpg',
      refundPolicy: ' Refunds up to 48 hours before. ',
      performances: [],
    } as never);
    expect(await loadOrderEventInfo(order, new AbortController().signal)).toEqual({
      poster: 'https://img.test/p.jpg',
      refundPolicy: 'Refunds up to 48 hours before.',
    });
  });
});
