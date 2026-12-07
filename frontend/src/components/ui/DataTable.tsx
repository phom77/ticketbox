import { ArrowDown, ArrowUp, ArrowUpDown, SearchX } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from './Button';
import { Pagination, type PaginationState } from './Pagination';

export type DataTableColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Label above the value in the stacked card layout; defaults to the header. Use '' to hide it. */
  cardLabel?: string;
  align?: 'start' | 'end';
  /** Codes, IDs and timestamps in the mono face. */
  mono?: boolean;
  /** Figures: tabular numbers, right-aligned. */
  numeric?: boolean;
  /** Cells with buttons or menus stay clickable above the whole-row link. */
  interactive?: boolean;
  /** Visually hide the header (for action columns); it stays available to assistive technology. */
  hideHeader?: boolean;
  /** The header becomes a sort button when the table has `sort`. */
  sortable?: boolean;
  /** Direction of the first click on this column; defaults to descending for figures, ascending otherwise. */
  firstSort?: SortDirection;
};

export type SortDirection = 'asc' | 'desc';

/** Sorting is done by the caller (all rows, before paging); the table shows the state and reports clicks. */
export type DataTableSort = {
  key: string | null;
  direction: SortDirection;
  onChange: (next: { key: string; direction: SortDirection }) => void;
};

export type DataTableSelection<T> = {
  selected: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  /** Accessible name of a row's checkbox, for example the order reference. */
  rowLabel: (row: T) => string;
  /** Rows that cannot take part (nothing to act on) show no checkbox and are skipped by select all. */
  isSelectable?: (row: T) => boolean;
};

/**
 * The shared table: natural height (the page scrolls), sticky header, optional whole-row link,
 * optional row selection, pagination, loading and empty states, and labelled cards below 760px.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  getRowHref,
  caption,
  loading,
  filtered,
  empty,
  filteredEmpty,
  onClearFilters,
  pagination,
  selection,
  sort,
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  getRowHref?: (row: T) => string;
  /** Accessible name of the table. */
  caption: string;
  loading?: boolean;
  /** True when filters or a search narrow the list, so an empty result is not "nothing yet". */
  filtered?: boolean;
  empty?: ReactNode;
  filteredEmpty?: ReactNode;
  onClearFilters?: () => void;
  pagination?: PaginationState;
  selection?: DataTableSelection<T>;
  sort?: DataTableSort;
}) {
  const { t } = useTranslation('ui');
  const wrapRef = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);

  // Sticky headers need the page as scroll container, so the wrapper only scrolls sideways when it must.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const measure = () => setScrolls(wrap.scrollWidth > wrap.clientWidth + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [rows, columns.length, loading]);

  if (loading) {
    return (
      <div className="tb-table-state" role="status">
        <span className="sr-only">{t('ui:table_loading')}</span>
        <div aria-hidden="true" className="tb-skeleton-rows">
          {Array.from({ length: 5 }, (_, index) => (
            <span key={index} className="tb-skeleton" />
          ))}
        </div>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="tb-table-state tb-table-empty">
        <SearchX size={22} aria-hidden="true" />
        {filtered ? (
          <>
            {filteredEmpty ?? <p>{t('ui:table_filteredEmpty')}</p>}
            {onClearFilters ? (
              <Button size="sm" onClick={onClearFilters}>
                {t('ui:table_clearFilters')}
              </Button>
            ) : null}
          </>
        ) : (
          (empty ?? <p>{t('ui:table_empty')}</p>)
        )}
      </div>
    );
  }

  const keys = rows.map(rowKey);
  const selectableKeys = rows.filter((row) => selection?.isSelectable?.(row) ?? true).map(rowKey);
  const allSelected =
    !!selection &&
    selectableKeys.length > 0 &&
    selectableKeys.every((key) => selection.selected.has(key));
  const someSelected = !!selection && selectableKeys.some((key) => selection.selected.has(key));

  function toggle(key: string) {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    selection.onChange(next);
  }

  return (
    <div className="tb-table-block">
      <div className="tb-table-wrap" ref={wrapRef} data-scrolls={scrolls || undefined}>
        <table className="tb-table" aria-label={caption}>
          <thead>
            <tr>
              {selection ? (
                <th scope="col" className="tb-table-select">
                  <input
                    type="checkbox"
                    aria-label={t('ui:table_selectAll')}
                    checked={allSelected}
                    disabled={selectableKeys.length === 0}
                    ref={(input) => {
                      if (input) input.indeterminate = someSelected && !allSelected;
                    }}
                    onChange={() => {
                      const next = new Set(selection.selected);
                      selectableKeys.forEach((key) =>
                        allSelected ? next.delete(key) : next.add(key),
                      );
                      selection.onChange(next);
                    }}
                  />
                </th>
              ) : null}
              {columns.map((column) => {
                const sorted = sort && column.sortable && sort.key === column.key;
                const first = column.firstSort ?? (column.numeric ? 'desc' : 'asc');
                const SortIcon = sorted
                  ? sort.direction === 'asc'
                    ? ArrowUp
                    : ArrowDown
                  : ArrowUpDown;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    data-align={column.numeric ? 'end' : column.align}
                    aria-sort={
                      sorted ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined
                    }
                  >
                    {column.hideHeader ? (
                      <span className="sr-only">{column.header}</span>
                    ) : sort && column.sortable ? (
                      <button
                        type="button"
                        className="tb-table-sort"
                        data-active={sorted ? '' : undefined}
                        onClick={() =>
                          sort.onChange({
                            key: column.key,
                            direction: sorted ? (sort.direction === 'asc' ? 'desc' : 'asc') : first,
                          })
                        }
                      >
                        {column.header}
                        <SortIcon size={15} aria-hidden="true" />
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => {
              const key = keys[rowIndex];
              const href = getRowHref?.(row);
              const primary = columns.findIndex((column) => !column.interactive);
              return (
                <tr
                  key={key}
                  data-linked={href ? '' : undefined}
                  data-selected={selection?.selected.has(key) ? '' : undefined}
                >
                  {selection ? (
                    <td className="tb-table-select" data-interactive="">
                      {selection.isSelectable?.(row) === false ? null : (
                        <input
                          type="checkbox"
                          aria-label={t('ui:table_selectRow', { label: selection.rowLabel(row) })}
                          checked={selection.selected.has(key)}
                          onChange={() => toggle(key)}
                        />
                      )}
                    </td>
                  ) : null}
                  {columns.map((column, index) => {
                    const isPrimary = index === primary;
                    // The first real column is the card title, so it carries no label row.
                    const label = isPrimary ? '' : (column.cardLabel ?? column.header);
                    const content = column.cell(row);
                    return (
                      <td
                        key={column.key}
                        data-label={column.hideHeader ? '' : label}
                        data-primary={isPrimary ? '' : undefined}
                        data-align={column.numeric ? 'end' : column.align}
                        data-mono={column.mono ? '' : undefined}
                        data-numeric={column.numeric ? '' : undefined}
                        data-interactive={column.interactive ? '' : undefined}
                      >
                        <div className="tb-cell">
                          {href && isPrimary ? (
                            <Link className="tb-row-link" to={href}>
                              {content}
                            </Link>
                          ) : (
                            content
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pagination ? <Pagination {...pagination} shown={rows.length} /> : null}
    </div>
  );
}
