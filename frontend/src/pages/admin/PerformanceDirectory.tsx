import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, CalendarDays, Search } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { Page } from '../../api/concerts';
import {
  findOperatingPerformances,
  type OperationsPerformance,
} from '../../api/performanceOperations';
import { ActionMenu } from '../../components/admin/ActionMenu';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { SaleStatus } from './SaleStatus';
import { namespace, operatingDate, roots, indexUrl } from './performanceOperationsShared';

type RowAction = 'open' | 'orders';

/** Live operations: find a performance, then pause, postpone, cancel or complete it. */
export function PerformanceDirectory({ query, page }: { query: string; page: number }) {
  const { t } = useTranslation(namespace);
  const navigate = useNavigate();
  const [, setParams] = useSearchParams();
  const [results, setResults] = useState<Page<OperationsPerformance> | null>(null);
  const [failure, setFailure] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void findOperatingPerformances(query, page, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setResults(result);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setFailure(
            error instanceof Error ? error.message : t('performance-operations:directoryFailed'),
          );
      });
    return () => controller.abort();
  }, [page, query, t, version]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = String(new FormData(event.currentTarget).get('query') ?? '').trim();
    setParams(term ? { q: term } : {});
  }

  function act(show: OperationsPerformance, action: RowAction) {
    if (action === 'open') navigate(indexUrl(query, page, show.id));
    else navigate('/admin/orders?' + new URLSearchParams({ concertId: show.id }));
  }

  return (
    <>
      <AdminPageHeader
        title={t('performances:operations')}
        description={t('performance-operations:directoryDescription')}
      />
      <div className="ops-toolbar">
        <form className="ops-field ops-field-grow" onSubmit={search} role="search">
          <label className="ops-search">
            <Search aria-hidden size={18} />
            <input
              type="search"
              name="query"
              defaultValue={query}
              aria-label={t('performance-operations:searchLabel')}
              placeholder={t('performance-operations:searchPlaceholder')}
              maxLength={200}
            />
          </label>
        </form>
        {results && (
          <p className="performance-ops-muted" role="status">
            {t('performance-operations:results', { count: results.totalElements })}
          </p>
        )}
      </div>
      {failure && (
        <p className="admin-notice error" role="alert">
          {failure}{' '}
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => {
              setFailure('');
              setVersion((value) => value + 1);
            }}
          >
            {t('performances:refresh')}
          </button>
        </p>
      )}
      {!failure && !results && <p role="status">{t('performance-operations:loading')}</p>}
      {results && !results.content.length && !failure && (
        <section className="ops-empty">
          <CalendarDays size={24} aria-hidden />
          <h2>
            {t(
              query
                ? 'performance-operations:noMatches'
                : page
                  ? 'performance-operations:noPage'
                  : 'performance-operations:noShows',
            )}
          </h2>
          <p>
            {t(
              query || page
                ? 'performance-operations:noMatchesHelp'
                : 'performance-operations:noShowsHelp',
            )}
          </p>
          {(query || page > 0) && (
            <Link className="admin-secondary-action" to={roots}>
              {t('performance-operations:resetSearch')}
            </Link>
          )}
        </section>
      )}
      {results && !!results.content.length && (
        <div className="admin-data-panel">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">{t('performance-operations:event')}</th>
                  <th scope="col">{t('performances:venueHeading')}</th>
                  <th scope="col">{t('performances:startsAt')}</th>
                  <th scope="col">{t('performance-operations:saleStatus')}</th>
                  <th scope="col">
                    <span className="sr-only">{t('admin:ops_rowActions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.content.map((show) => (
                  <tr key={show.id}>
                    <th scope="row">
                      <Link
                        className="admin-table-primary"
                        to={indexUrl(query, page, show.id)}
                        aria-label={t('performance-operations:openShow', {
                          title: show.title,
                          venue: show.venueName,
                          time: operatingDate(show.startsAt, show),
                        })}
                      >
                        {show.title}
                        <ArrowRight size={15} aria-hidden />
                      </Link>
                    </th>
                    <td>
                      {show.venueName}
                      <span className="admin-table-secondary">{show.spaceName}</span>
                    </td>
                    <td>
                      <time dateTime={show.startsAt}>{operatingDate(show.startsAt, show)}</time>
                    </td>
                    <td>
                      <SaleStatus performance={show} />
                    </td>
                    <td>
                      <ActionMenu<RowAction>
                        variant="overflow"
                        label={t('admin:ops_rowActions')}
                        ariaLabel={t('admin:ops_rowActionsFor', { title: show.title })}
                        options={[
                          { value: 'open', label: t('admin:ops_openOperations') },
                          { value: 'orders', label: t('admin:ops_viewOrders') },
                        ]}
                        onSelect={(action) => act(show, action)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {results && results.totalPages > 1 && (
        <nav className="admin-pagination" aria-label={t('performance-operations:directory')}>
          <span role="status">
            {t('performance-operations:page', { current: page + 1, total: results.totalPages })}
          </span>
          <div>
            {page > 0 && (
              <Link className="admin-secondary-action" to={indexUrl(query, page - 1)}>
                {t('performances:previous')}
              </Link>
            )}
            {!results.last && (
              <Link className="admin-secondary-action" to={indexUrl(query, page + 1)}>
                {t('performances:next')}
              </Link>
            )}
          </div>
        </nav>
      )}
    </>
  );
}
