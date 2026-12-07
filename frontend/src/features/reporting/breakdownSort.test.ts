import { describe, expect, it } from 'vitest';
import type { SalesBreakdownRow } from '../../api/sales';
import { sortBreakdownRows } from './breakdownSort';

const row = (label: string, ticketsSold: number, startsAt?: string, netSales?: number) =>
  ({
    label,
    ticketsSold,
    ticketsRefunded: 0,
    netTickets: ticketsSold,
    orders: 1,
    startsAt,
    netSales,
  }) as SalesBreakdownRow;

const rows = [
  row('B', 5, '2026-12-20T12:00:00Z', 100),
  row('A', 9, '2026-12-10T12:00:00Z'),
  row('C', 1, '2026-12-15T12:00:00Z', 300),
];

describe('sortBreakdownRows', () => {
  it('keeps the report order without a sort', () => {
    expect(sortBreakdownRows(rows, null, 'desc')).toBe(rows);
  });

  it('orders by tickets sold and by start date', () => {
    expect(sortBreakdownRows(rows, 'sold', 'desc').map((r) => r.label)).toEqual(['A', 'B', 'C']);
    expect(sortBreakdownRows(rows, 'label', 'asc').map((r) => r.label)).toEqual(['A', 'C', 'B']);
  });

  it('puts rows without the value last in both directions', () => {
    expect(sortBreakdownRows(rows, 'netSales', 'desc').map((r) => r.label)).toEqual([
      'C',
      'B',
      'A',
    ]);
    expect(sortBreakdownRows(rows, 'netSales', 'asc').map((r) => r.label)).toEqual(['B', 'C', 'A']);
  });
});
