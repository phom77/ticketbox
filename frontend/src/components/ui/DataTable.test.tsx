import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';
import { pageWindow } from './pageWindow';

const rows = [
  { id: 'a', ref: 'TBX-1', total: 10 },
  { id: 'b', ref: 'TBX-2', total: 20 },
];
const columns = [
  { key: 'ref', header: 'Order', cell: (row: (typeof rows)[number]) => row.ref, mono: true },
  { key: 'total', header: 'Total', cell: (row: (typeof rows)[number]) => row.total, numeric: true },
];

describe('DataTable', () => {
  it('selects all rows on the page from the header checkbox', () => {
    const onChange = vi.fn();
    render(
      <MemoryRouter>
        <DataTable
          caption="Orders"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          selection={{ selected: new Set(), onChange, rowLabel: (row) => row.ref }}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }));
    expect([...onChange.mock.calls[0][0]]).toEqual(['a', 'b']);
    expect(screen.getByRole('checkbox', { name: 'Select TBX-2' })).toBeInTheDocument();
  });

  it('skips rows that cannot be selected', () => {
    const onChange = vi.fn();
    render(
      <MemoryRouter>
        <DataTable
          caption="Orders"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          selection={{
            selected: new Set(),
            onChange,
            rowLabel: (row) => row.ref,
            isSelectable: (row) => row.id === 'b',
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('checkbox', { name: 'Select TBX-1' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }));
    expect([...onChange.mock.calls[0][0]]).toEqual(['b']);
  });

  it('marks the current page and moves between pages', () => {
    const onPageChange = vi.fn();
    render(
      <MemoryRouter>
        <DataTable
          caption="Orders"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          pagination={{ page: 0, size: 2, total: 9, onPageChange }}
        />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: 'Pagination' });
    expect(within(nav).getByRole('button', { name: 'Page 1' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    fireEvent.click(within(nav).getByRole('button', { name: 'Next' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    expect(within(nav).getByText('Showing 1–2 of 9')).toBeInTheDocument();
  });

  it('offers to clear filters when a filtered list is empty', () => {
    const onClear = vi.fn();
    render(
      <DataTable
        caption="Orders"
        columns={columns}
        rows={[]}
        rowKey={(row) => row.id}
        filtered
        onClearFilters={onClear}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onClear).toHaveBeenCalled();
  });
});

describe('pageWindow', () => {
  it('keeps the ends and neighbours and collapses the rest', () => {
    expect(pageWindow(0, 1)).toEqual([0]);
    expect(pageWindow(5, 12)).toEqual([0, 'gap', 4, 5, 6, 'gap', 11]);
  });

  it('makes sortable headers buttons that report the next direction and show the current one', () => {
    const onChange = vi.fn();
    const sortable = columns.map((column) => ({ ...column, sortable: true }));
    const { rerender } = render(
      <MemoryRouter>
        <DataTable
          caption="Orders"
          columns={sortable}
          rows={rows}
          rowKey={(row) => row.id}
          sort={{ key: null, direction: 'desc', onChange }}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Total' }));
    expect(onChange).toHaveBeenLastCalledWith({ key: 'total', direction: 'desc' });
    fireEvent.click(screen.getByRole('button', { name: 'Order' }));
    expect(onChange).toHaveBeenLastCalledWith({ key: 'ref', direction: 'asc' });
    rerender(
      <MemoryRouter>
        <DataTable
          caption="Orders"
          columns={sortable}
          rows={rows}
          rowKey={(row) => row.id}
          sort={{ key: 'total', direction: 'desc', onChange }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('columnheader', { name: 'Total' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Total' }));
    expect(onChange).toHaveBeenLastCalledWith({ key: 'total', direction: 'asc' });
  });
});
