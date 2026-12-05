import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClientError, isRequestCanceled } from '../../../api/client';
import {
  getOperationsReport,
  type OperationsPage,
  type OperationsPerformanceRow,
} from '../../../api/operations';
import {
  Button,
  ButtonLink,
  DataTable,
  EmptyState,
  LifecycleBadge,
  SalesBadge,
  type DataTableColumn,
} from '../../../components/ui';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import type { AdminReportFilterValues } from './useAdminReportFilters';

const PAGE_SIZE = 20;
type State =
  | { key: string; page: OperationsPage<OperationsPerformanceRow> }
  | { key: string; error: 'load' | 'denied' | 'period' };

/** Reports › Operations for admins: performances with their two badges and a link to open each one. */
export function AdminOperationsReport({
  filters,
  returnTo,
}: {
  filters: AdminReportFilterValues;
  returnTo: string;
}) {
  const { t } = useTranslation();
  const [pageIndex, setPageIndex] = useState(0);
  const [state, setState] = useState<State>();
  const [retry, setRetry] = useState(0);
  const period = filters.explicitPeriod && !filters.error;
  const key = JSON.stringify([
    filters.organizationId,
    filters.eventId,
    period ? filters.instants : null,
    pageIndex,
    retry,
  ]);
  const current = state?.key === key ? state : undefined;

  useEffect(() => {
    setPageIndex(0);
  }, [filters.organizationId, filters.eventId, filters.from, filters.to]);

  useEffect(() => {
    if (filters.error && filters.explicitPeriod) return;
    const controller = new AbortController();
    getOperationsReport(
      'admin',
      {
        organizationId: filters.organizationId || undefined,
        eventId: filters.eventId || undefined,
        from: period ? filters.instants.from : undefined,
        to: period ? filters.instants.to : undefined,
        page: pageIndex,
        size: PAGE_SIZE,
      },
      controller.signal,
    )
      .then((page) => {
        if (!controller.signal.aborted) setState({ key, page });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        const status = failure instanceof ApiClientError ? failure.status : 0;
        setState({
          key,
          error: status === 403 ? 'denied' : status === 400 ? 'period' : 'load',
        });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const syncText = (acknowledged: boolean | null) =>
    t(
      acknowledged === null
        ? 'operations-reports:noData'
        : acknowledged
          ? 'operations-reports:synced'
          : 'operations-reports:awaitingSync',
    );

  const columns: DataTableColumn<OperationsPerformanceRow>[] = [
    {
      key: 'event',
      header: t('operations-reports:concert'),
      cell: (row) => (
        <span className="admin-reports-primary">
          <strong>{row.title}</strong>
          <small>{[row.venueName, row.spaceName].filter(Boolean).join(' · ')}</small>
        </span>
      ),
    },
    {
      key: 'starts',
      header: t('operations-reports:performanceTime'),
      cell: (row) =>
        row.startsAt ? (
          <time dateTime={row.startsAt}>{formatAdminDateTime(row.startsAt)}</time>
        ) : (
          t('operations-reports:unscheduled')
        ),
    },
    {
      key: 'lifecycle',
      header: t('admin-platform:ops_lifecycle'),
      cell: (row) => <LifecycleBadge status={row.lifecycle} />,
    },
    {
      key: 'sales',
      header: t('admin-platform:ops_sales'),
      cell: (row) => <SalesBadge status={row.sales} />,
    },
    {
      key: 'sync',
      header: t('admin-platform:ops_sync'),
      cell: (row) => (
        <span className="admin-reports-primary">
          <span>
            {t('admin-platform:ops_syncTickets', { state: syncText(row.ticketingAcknowledged) })}
          </span>
          <small>
            {t('admin-platform:ops_syncCheckin', { state: syncText(row.checkinAcknowledged) })}
          </small>
        </span>
      ),
    },
    {
      key: 'open',
      header: t('admin-platform:ops_open'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (row) => (
        <ButtonLink
          size="sm"
          to={`/admin/events/${encodeURIComponent(row.eventId)}?${new URLSearchParams({ returnTo, show: row.id })}`}
          aria-label={t('admin-platform:ops_openNamed', {
            title: row.title,
            date: row.startsAt
              ? formatAdminDateTime(row.startsAt)
              : t('operations-reports:unscheduled'),
          })}
        >
          {t('admin-platform:ops_open')}
        </ButtonLink>
      ),
    },
  ];

  if (current && 'error' in current) {
    return (
      <div role="alert">
        <EmptyState
          title={t(`admin-platform:ops_error_${current.error}`)}
          action={
            current.error === 'denied' ? undefined : (
              <Button
                size="sm"
                onClick={() => {
                  setState(undefined);
                  setRetry((value) => value + 1);
                }}
              >
                {t('operations-reports:retry')}
              </Button>
            )
          }
        />
      </div>
    );
  }
  if (filters.error && filters.explicitPeriod) return null;
  const page = current && 'page' in current ? current.page : undefined;
  const narrowed = !!(filters.organizationId || filters.eventId || period);
  return (
    <DataTable
      caption={t('admin-platform:ops_caption')}
      columns={columns}
      rows={page?.content ?? []}
      rowKey={(row) => row.id}
      loading={!page}
      filtered={narrowed}
      empty={<p>{t('operations-reports:empty')}</p>}
      pagination={{
        page: pageIndex,
        size: PAGE_SIZE,
        total: page?.totalElements ?? 0,
        onPageChange: setPageIndex,
      }}
    />
  );
}
