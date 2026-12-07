import type { SalesBreakdownRow } from '../../api/sales';
import type { SortDirection } from '../../components/ui';

type SortValue = (row: SalesBreakdownRow) => number | string | undefined;

/** What each sortable column orders by. The first column orders by start time when rows have one. */
const SORT_VALUES: Record<string, SortValue> = {
  label: (row) => row.startsAt ?? row.label ?? '',
  sold: (row) => row.ticketsSold,
  refunded: (row) => row.ticketsRefunded,
  net: (row) => row.netTickets,
  orders: (row) => row.orders,
  sellThrough: (row) => row.sellThrough,
  gross: (row) => row.grossSales,
  refunds: (row) => row.refunds,
  netSales: (row) => row.netSales,
};

/** Rows ordered by a column; missing values go last in either direction, ties keep the report order. */
export function sortBreakdownRows(
  rows: SalesBreakdownRow[],
  key: string | null,
  direction: SortDirection,
) {
  const value = key ? SORT_VALUES[key] : undefined;
  if (!value) return rows;
  const factor = direction === 'asc' ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index, sortBy: value(row) }))
    .sort((a, b) => {
      if (a.sortBy === undefined || b.sortBy === undefined) {
        if (a.sortBy === b.sortBy) return a.index - b.index;
        return a.sortBy === undefined ? 1 : -1;
      }
      const order =
        typeof a.sortBy === 'number' && typeof b.sortBy === 'number'
          ? a.sortBy - b.sortBy
          : String(a.sortBy).localeCompare(String(b.sortBy));
      return order * factor || a.index - b.index;
    })
    .map((entry) => entry.row);
}
