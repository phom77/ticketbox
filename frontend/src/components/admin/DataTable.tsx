import './admin-ui.css';
import { ChevronLeft, ChevronRight, SearchX } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { numberFormatter } from '../../data/formatters';

export type DataTableColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Label above the value in the stacked card layout; defaults to the header. Use '' to hide it. */
  cardLabel?: string;
  align?: 'start' | 'end';
  /** Cells with buttons or menus stay clickable above the whole-row link. */
  interactive?: boolean;
  /** Visually hide the header (for action columns); it stays available to assistive technology. */
  hideHeader?: boolean;
};

export type DataTablePagination = {
  /** Zero-based page index. */
  page: number;
  size: number;
  total: number;
  onPageChange: (page: number) => void;
};

const integer = numberFormatter();

/**
 * The shared admin table: natural height (the page scrolls, never the table), a sticky header,
 * an optional whole-row link, pagination, loading and empty states, and labeled cards below 760px.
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
}: {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  getRowHref?: (row: T) => string;
  /** Accessible name of the table. */
  caption: string;
  loading?: boolean;
  /** True when filters or a search are narrowing the list, so an empty result is not "nothing yet". */
  filtered?: boolean;
  empty?: ReactNode;
  filteredEmpty?: ReactNode;
  onClearFilters?: () => void;
  pagination?: DataTablePagination;
}) {
  const { t } = useTranslation('admin-ui');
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
    const table = wrap.firstElementChild;
    if (table) observer.observe(table);
    return () => observer.disconnect();
  }, [rows, columns.length, loading]);

  if (loading) {
    return (
      <div className="adm-table-state" role="status">
        <span className="sr-only">{t('admin-ui:table_loading')}</span>
        <div aria-hidden="true" className="adm-skeleton-rows">
          {Array.from({ length: 5 }, (_, index) => (
            <span key={index} className="adm-skeleton-row" />
          ))}
        </div>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="adm-table-state adm-table-empty">
        <SearchX size={22} aria-hidden="true" />
        {filtered ? (
          <>
            {filteredEmpty ?? <p>{t('admin-ui:table_filteredEmpty')}</p>}
            {onClearFilters ? (
              <button type="button" className="admin-secondary-action" onClick={onClearFilters}>
                {t('admin-ui:table_clearFilters')}
              </button>
            ) : null}
          </>
        ) : (
          (empty ?? <p>{t('admin-ui:table_empty')}</p>)
        )}
      </div>
    );
  }

  const first = pagination ? pagination.page * pagination.size + 1 : 0;
  const last = pagination ? Math.min(first + rows.length - 1, pagination.total) : 0;
  const pages = pagination ? Math.max(1, Math.ceil(pagination.total / pagination.size)) : 1;

  return (
    <div className="adm-table-block">
      <div className="adm-table-wrap" ref={wrapRef} data-scrolls={scrolls || undefined}>
        <table className="adm-table" aria-label={caption}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.key} scope="col" data-align={column.align}>
                  {column.hideHeader ? (
                    <span className="sr-only">{column.header}</span>
                  ) : (
                    column.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const href = getRowHref?.(row);
              const primary = columns.findIndex((column) => !column.interactive);
              return (
                <tr key={rowKey(row)} data-linked={href ? '' : undefined}>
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
                        data-align={column.align}
                        data-interactive={column.interactive ? '' : undefined}
                      >
                        <div className="adm-cell">
                          {href && isPrimary ? (
                            <Link className="adm-row-link" to={href}>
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
      {pagination && pagination.total > pagination.size ? (
        <nav className="adm-pagination" aria-label={t('admin-ui:table_pagination')}>
          <span>
            {t('admin-ui:table_range', {
              from: integer.format(first),
              to: integer.format(last),
              total: integer.format(pagination.total),
            })}
          </span>
          <div>
            <button
              type="button"
              className="admin-secondary-action ops-compact"
              disabled={pagination.page <= 0}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
            >
              <ChevronLeft size={16} aria-hidden="true" />
              {t('admin-ui:table_previous')}
            </button>
            <button
              type="button"
              className="admin-secondary-action ops-compact"
              disabled={pagination.page >= pages - 1}
              onClick={() => pagination.onPageChange(pagination.page + 1)}
            >
              {t('admin-ui:table_next')}
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
