import { useTranslation } from 'react-i18next';
import { numberFormatter } from '../../data/formatters';
import { pageWindow } from './pageWindow';

export type PaginationState = {
  /** Zero-based page index. */
  page: number;
  size: number;
  total: number;
  onPageChange: (page: number) => void;
};

const integer = numberFormatter();

/** "Showing 1–20 of 1,428" with Previous, page numbers and Next. Hidden when everything fits on one page. */
export function Pagination({
  page,
  size,
  total,
  onPageChange,
  shown,
}: PaginationState & { /** Rows on this page; defaults to a full page. */ shown?: number }) {
  const { t } = useTranslation('ui');
  if (total <= size) return null;
  const pages = Math.max(1, Math.ceil(total / size));
  const first = page * size + 1;
  const last = Math.min(first + (shown ?? size) - 1, total);
  return (
    <nav className="tb-pagination" aria-label={t('ui:table_pagination')}>
      <span>
        {t('ui:table_range', {
          from: integer.format(first),
          to: integer.format(last),
          total: integer.format(total),
        })}
      </span>
      <div>
        <button type="button" disabled={page <= 0} onClick={() => onPageChange(page - 1)}>
          {t('ui:table_previous')}
        </button>
        {pageWindow(page, pages).map((entry, index) =>
          entry === 'gap' ? (
            <span key={`gap-${index}`} className="tb-pagination-gap" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={entry}
              type="button"
              className="tb-pagination-page"
              aria-current={entry === page ? 'page' : undefined}
              aria-label={t('ui:table_page', { page: entry + 1 })}
              onClick={() => onPageChange(entry)}
            >
              {integer.format(entry + 1)}
            </button>
          ),
        )}
        <button type="button" disabled={page >= pages - 1} onClick={() => onPageChange(page + 1)}>
          {t('ui:table_next')}
        </button>
      </div>
    </nav>
  );
}
