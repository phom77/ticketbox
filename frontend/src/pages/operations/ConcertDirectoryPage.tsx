import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, BarChart3, Eye, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  getOperationsEvents,
  type OperationsEventRow,
  type OperationsPage,
} from '../../api/operations';
import { AdminPageHeader } from '../../components/admin/AdminPageHeader';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { numberFormatter } from '../../data/formatters';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { eventStatusKey } from '../../features/operations/eventStatus';
import './ConcertDirectoryPage.css';

const date = { format: (value: Date) => formatAdminDateTime(value) };
const number = numberFormatter();

const statuses = [
  'DRAFT',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'SCHEDULED',
  'ON_SALE',
  'SOLD_OUT',
  'PAST',
  'CANCELLED',
] as const;

function concertPath(concert: OperationsEventRow) {
  const base = `/organizer/events/${encodeURIComponent(concert.id)}`;
  if (concert.actionPerformanceId) {
    const search = new URLSearchParams({ show: concert.actionPerformanceId });
    if (concert.changesRequested) search.set('step', 'review');
    return base + '?' + search;
  }
  return base;
}

/** The organizer's event list. Platform admins use the Events page under /admin/events. */
export function ConcertDirectoryPage() {
  const { t } = useTranslation();
  const [parameters, setParameters] = useSearchParams();
  const query = parameters.get('q') ?? '';
  const status = parameters.get('status') ?? '';
  const page = Math.max(0, Math.min(1_000_000, parseInt(parameters.get('page') ?? '', 10) || 0));
  const [retry, setRetry] = useState(0);
  const searchKey = JSON.stringify([query, status, page, retry]);
  const [result, setResult] = useState<{
    key: string;
    data?: OperationsPage<OperationsEventRow>;
    error?: string;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    void getOperationsEvents('organizer', { query, status, page }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key: searchKey, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setResult({ key: searchKey, error: error instanceof Error ? error.message : '' });
      });
    return () => controller.abort();
  }, [query, status, page, searchKey]);

  const loaded = result?.key === searchKey ? result : undefined;
  const listing = loaded?.data;
  const filtered = Boolean(query || status || page);
  const firstOrganizerConcert = !filtered;
  const title = t('performances:eventList');
  const path = '/organizer/events';

  function changeFilter(key: string, value: string) {
    const next = new URLSearchParams(parameters);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setParameters(next);
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('q');
    changeFilter('q', String(value ?? '').trim());
  }

  return (
    <>
      <AdminPageHeader
        title={title}
        actions={
          <Link className="admin-primary-action" to="/organizer/events/new">
            {t('performances:createConcert')}
          </Link>
        }
      />
      <form
        className="ops-toolbar concert-directory-filters"
        role="search"
        key={query}
        onSubmit={applySearch}
      >
        <div className="concert-directory-search ops-field-grow">
          <label className="ops-field">
            {t('concert-directory:search')}
            <span className="ops-search">
              <Search size={18} aria-hidden="true" />
              <input type="search" name="q" defaultValue={query} maxLength={160} />
            </span>
          </label>
          <button className="admin-secondary-action" type="submit">
            {t('concert-directory:apply')}
          </button>
        </div>
        <div className="ops-field ops-field-select">
          <span>{t('concert-directory:status')}</span>
          <WorkspaceSelect
            label={t('concert-directory:status')}
            value={status}
            onChange={(value) => changeFilter('status', value)}
            options={[
              { value: '', label: t('concert-directory:allStatuses') },
              ...(status === 'PREPARING'
                ? [{ value: 'PREPARING', label: t('concert-directory:preparing') }]
                : []),
              ...statuses.map((value) => ({ value, label: t(eventStatusKey(value)) })),
            ]}
          />
        </div>
      </form>
      {!loaded && <p role="status">{t('performances:loading')}</p>}
      {loaded && !listing && (
        <section className="admin-empty-state">
          <p role="alert">{loaded.error || t('requestFailed')}</p>
          <button
            className="admin-secondary-action"
            type="button"
            onClick={() => setRetry((value) => value + 1)}
          >
            {t('performances:refresh')}
          </button>
        </section>
      )}
      {listing && !listing.content.length && (
        <section className="admin-empty-state concert-directory-empty">
          <h2>
            {t(firstOrganizerConcert ? 'performances:noManagedEvents' : 'concert-directory:empty')}
          </h2>
          {firstOrganizerConcert && <p>{t('performances:noManagedEventsHelp')}</p>}
          {filtered && (
            <Link className="admin-secondary-action" to={path}>
              {t('concert-directory:clearFilters')}
            </Link>
          )}
        </section>
      )}
      {listing && listing.content.length > 0 && (
        <div className="admin-table-wrap" role="region" aria-label={title} tabIndex={0}>
          <table className="admin-table concert-directory-table">
            <thead>
              <tr>
                <th scope="col">{t('concert-directory:name')}</th>
                <th scope="col">{t('performances:setupNextShowColumn')}</th>
                <th scope="col">{t('concert-directory:status')}</th>
                <th scope="col">{t('concert-directory:actions')}</th>
              </tr>
            </thead>
            <tbody>
              {listing.content.map((concert) => (
                <tr key={concert.id}>
                  <td>
                    <div className="event-row-title">
                      <span className="event-row-poster" aria-hidden="true">
                        {concert.posterUrl ? <img src={concert.posterUrl} alt="" /> : null}
                      </span>
                      <span>
                        <Link
                          className="admin-table-primary"
                          to={concertPath(concert)}
                          state={{ directorySearch: parameters.toString() }}
                        >
                          {concert.title}
                        </Link>
                        <span className="admin-table-secondary">
                          {t('performances:performanceCount', { count: concert.performanceCount })}
                        </span>
                      </span>
                    </div>
                  </td>
                  <td>
                    {concert.nextStartsAt ? date.format(new Date(concert.nextStartsAt)) : '—'}
                  </td>
                  <td>
                    <strong>{t(eventStatusKey(concert.status))}</strong>
                    {concert.changesRequested && concert.changeReason && (
                      <span className="admin-table-secondary">{concert.changeReason}</span>
                    )}
                    {concert.contentChangeInReview && (
                      <span className="event-status-badge">
                        {t('concert-directory:contentInReview')}
                      </span>
                    )}
                  </td>
                  <td>
                    <div className="event-row-actions">
                      <Link
                        className="admin-primary-action ops-compact"
                        to={concertPath(concert)}
                        state={{ directorySearch: parameters.toString() }}
                      >
                        <ArrowRight size={16} aria-hidden="true" />
                        {t('concert-directory:open')}
                      </Link>
                      <Link
                        className="admin-secondary-action ops-compact"
                        to={`/organizer/events/${encodeURIComponent(concert.id)}/preview`}
                      >
                        <Eye size={16} aria-hidden="true" />
                        {t('concert-directory:preview')}
                      </Link>
                      <Link
                        className="admin-secondary-action ops-compact"
                        to={`/organizer/reports?${new URLSearchParams(
                          concert.legacyConcertId
                            ? { concertId: concert.legacyConcertId }
                            : { eventId: concert.id },
                        )}`}
                      >
                        <BarChart3 size={16} aria-hidden="true" />
                        {t('concert-directory:report')}
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {listing && (listing.totalElements > 0 || page > 0) && (
        <DirectoryPagination path={path} parameters={parameters} page={listing} />
      )}
    </>
  );
}

export function DirectoryPagination({
  path,
  parameters,
  page,
}: {
  path: string;
  parameters: URLSearchParams;
  page: Pick<OperationsPage<unknown>, 'number' | 'totalPages' | 'totalElements'>;
}) {
  const { t } = useTranslation();
  const pageUrl = (number: number) => {
    const next = new URLSearchParams(parameters);
    if (number > 0) next.set('page', String(number));
    else next.delete('page');
    return next.size ? path + '?' + next : path;
  };

  return (
    <nav className="concert-directory-pagination" aria-label={t('concert-directory:pagination')}>
      <span>{t('concert-directory:results', { total: number.format(page.totalElements) })}</span>
      {page.number > 0 && (
        <Link className="admin-secondary-action" to={pageUrl(page.number - 1)}>
          {t('performances:previous')}
        </Link>
      )}
      {page.number + 1 < page.totalPages && (
        <Link className="admin-secondary-action" to={pageUrl(page.number + 1)}>
          {t('performances:next')}
        </Link>
      )}
    </nav>
  );
}
