import { describe, expect, it } from 'vitest';
import type { Ticket } from '../../api/tickets';
import { groupTickets, summarizeStatuses } from './walletGroups';

const now = Date.parse('2026-12-01T00:00:00Z');
const day = (offset: number) => new Date(now + offset * 86_400_000).toISOString();

function ticket(id: string, concertId: string, status: Ticket['status'], startsAt: string): Ticket {
  return {
    id,
    referenceCode: 'TB-' + id,
    concertId,
    concertTitle: 'Event ' + concertId,
    ticketTypeId: 'tt',
    ticketTypeName: 'VIP',
    qrCode: 'qr-' + id,
    status,
    issuedAt: day(-20),
    performanceId: 'p-' + concertId,
    eventId: 'e-' + concertId,
    performanceVenueName: 'Opera House',
    performanceStartsAt: startsAt,
  };
}

describe('summarizeStatuses', () => {
  it('counts each status in a fixed order and skips empty ones', () => {
    expect(
      summarizeStatuses([
        { status: 'USED' },
        { status: 'VALID' },
        { status: 'VALID' },
        { status: 'VALID' },
      ]),
    ).toEqual([
      { status: 'VALID', count: 3 },
      { status: 'USED', count: 1 },
    ]);
    expect(summarizeStatuses([])).toEqual([]);
  });
});

describe('groupTickets', () => {
  const tickets = [
    ticket('a', 'later', 'VALID', day(30)),
    ticket('b', 'soon', 'VALID', day(3)),
    ticket('c', 'soon', 'USED', day(3)),
    ticket('d', 'old', 'USED', day(-5)),
    ticket('e', 'older', 'USED', day(-50)),
  ];

  it('puts the tickets of one event together and orders by date', () => {
    const groups = groupTickets(tickets, new Map(), null, now);
    expect(groups.map((group) => group.id)).toEqual(['soon', 'later', 'old', 'older']);
    expect(groups[0].tickets.map((item) => item.id)).toEqual(['b', 'c']);
    expect(groups.map((group) => group.upcoming)).toEqual([true, true, false, false]);
  });

  it('leads with the event the buyer arrived for', () => {
    const groups = groupTickets(tickets, new Map(), 'older', now);
    expect(groups[0].id).toBe('older');
  });
});
