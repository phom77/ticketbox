import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, type DataTableColumn } from './DataTable';

type Row = { id: string; name: string; sold: number };
const rows: Row[] = [
  { id: 'a', name: 'Alpha', sold: 5 },
  { id: 'b', name: 'Beta', sold: 7 },
];
const columns: DataTableColumn<Row>[] = [
  { key: 'name', header: 'Event', cell: (row) => row.name },
  { key: 'sold', header: 'Sold', align: 'end', cell: (row) => row.sold },
  {
    key: 'actions',
    header: 'Actions',
    hideHeader: true,
    interactive: true,
    cell: () => <button>Go</button>,
  },
];

function setup(props: Partial<Parameters<typeof DataTable<Row>>[0]> = {}) {
  return render(
    <MemoryRouter>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        caption="Events"
        {...props}
      />
    </MemoryRouter>,
  );
}

describe('DataTable', () => {
  it('renders typed columns with header cells and card labels', () => {
    setup();
    const table = screen.getByRole('table', { name: 'Events' });
    expect(within(table).getByRole('columnheader', { name: 'Event' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
    const cell = within(table).getByText('Alpha').closest('td');
    // The first column is the card title, so it has no label row.
    expect(cell).toHaveAttribute('data-label', '');
    expect(cell).toHaveAttribute('data-primary');
    expect(screen.getAllByRole('row')).toHaveLength(3);
  });

  it('links the whole row through the first non-interactive cell', () => {
    setup({ getRowHref: (row) => `/events/${row.id}` });
    expect(screen.getByRole('link', { name: 'Alpha' })).toHaveAttribute('href', '/events/a');
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('shows a skeleton while loading', () => {
    setup({ loading: true });
    expect(screen.getByRole('status')).toHaveTextContent('Loading results');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('tells an empty list from a filtered-empty one', async () => {
    const clear = vi.fn();
    const { rerender } = setup({ rows: [] });
    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument();
    rerender(
      <MemoryRouter>
        <DataTable
          columns={columns}
          rows={[]}
          rowKey={(row) => row.id}
          caption="Events"
          filtered
          onClearFilters={clear}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('No results match your filters.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(clear).toHaveBeenCalled();
  });

  it('pages through results', async () => {
    const onPageChange = vi.fn();
    setup({ pagination: { page: 0, size: 2, total: 5, onPageChange } });
    expect(screen.getByText('Showing 1–2 of 5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });

  it('omits pagination when everything fits on one page', () => {
    setup({ pagination: { page: 0, size: 25, total: 2, onPageChange: vi.fn() } });
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });
});
