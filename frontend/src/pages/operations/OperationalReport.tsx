import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  getOperationsEvents,
  getOperationsReport,
  type OperationsPage,
  type OperationsPerformanceRow,
} from '../../api/operations';
import type { ManagementApiScope } from '../../api/admin';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import {
  Badge,
  Button,
  Callout,
  DataTable,
  EmptyState,
  FilterBar,
  type BadgeTone,
  type DataTableColumn,
  type FilterChip,
} from '../../components/ui';
import { formatAdminDateTime } from '../../features/format/adminDateTime';
import { GrantAccessState } from '../../features/organizations/OrganizationProvider';
import { ReportEventPicker } from '../../features/reporting/ReportEventPicker';
import { ReportPeriodPicker } from '../../features/reporting/ReportPeriodPicker';
import { reportingToday, shiftDate } from '../../features/reporting/salesPeriod';
import '../../features/reporting/reports.css';

const PAGE_SIZE = 20;
const dayInMs = 86400000;
const reportStatuses = [
  'ON_SALE_NOW',
  'UPCOMING',
  'DRAFT',
  'ON_SALE',
  'SOLD_OUT',
  'CANCELLED',
  'COMPLETED',
] as const;
const statusTone: Record<(typeof reportStatuses)[number], BadgeTone> = {
  ON_SALE_NOW: 'success',
  UPCOMING: 'info',
  DRAFT: 'neutral',
  ON_SALE: 'success',
  SOLD_OUT: 'warning',
  CANCELLED: 'danger',
  COMPLETED: 'neutral',
};
const reviewTone: Record<string, BadgeTone> = {
  SUBMITTED: 'info',
  SCHEDULED: 'info',
  CHANGES_REQUESTED: 'warning',
  REJECTED: 'danger',
  HELD: 'warning',
  RELEASED: 'success',
  MISSED: 'danger',
  PUBLISHED: 'success',
  ON_SALE: 'success',
};
const offsetDateTime =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;

function instantIsValid(value: string | undefined) {
  if (!value) return true;
  const day = value.slice(0, 10);
  const date = Date.parse(`${day}T00:00:00Z`);
  return (
    offsetDateTime.test(value) &&
    !day.startsWith('0000-') &&
    Number.isFinite(date) &&
    new Date(date).toISOString().startsWith(day) &&
    Number.isFinite(Date.parse(value))
  );
}

function pageNumber(value: string | null) {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 && number <= 2147483647 ? number : 0;
}

function readFilters(params: URLSearchParams) {
  return {
    from: params.get('from') ?? undefined,
    to: params.get('to') ?? undefined,
    asOf: params.get('asOf') ?? undefined,
    eventId: params.get('eventId') || undefined,
    concertId: params.get('concertId') || undefined,
    performanceId: params.get('performanceId') || undefined,
    status: params.get('status') || undefined,
    page: pageNumber(params.get('page')),
  };
}

type Filters = ReturnType<typeof readFilters>;
type Query = Omit<Filters, 'page'>;
type FilterProblem = 'invalidPeriod' | 'reversedPeriod' | 'rangeTooLong' | 'requestPeriod';
type State =
  | { key: string; result: OperationsPage<OperationsPerformanceRow> }
  | { key: string; error: 'loadError' | 'requestPeriod' | 'denied' };

function periodError(filters: Pick<Filters, 'from' | 'to' | 'asOf'>): FilterProblem | undefined {
  if (![filters.from, filters.to, filters.asOf].every(instantIsValid)) return 'invalidPeriod';
  if (filters.from && filters.to) {
    const duration = Date.parse(filters.to) - Date.parse(filters.from);
    if (duration <= 0) return 'reversedPeriod';
    if (duration > 366 * dayInMs) return 'rangeTooLong';
  }
  return undefined;
}

/** The reporting-zone day of an instant; an exclusive end instant is shown as the day before it. */
function zoneDay(instant: string | undefined, exclusiveEnd = false) {
  if (!instant || !instantIsValid(instant)) return '';
  return reportingToday(new Date(Date.parse(instant) - (exclusiveEnd ? 1 : 0)));
}

function performancePath(
  row: OperationsPerformanceRow,
  scope: ManagementApiScope,
  returnTo: string,
) {
  const params = new URLSearchParams({ returnTo });
  params.set('show', row.id);
  return `/${scope}/events/${encodeURIComponent(row.eventId)}?${params}`;
}

/** Reports › Operations for organizers: performances with status, publication and sync badges. */
export function OperationalReport({ scope }: { scope: ManagementApiScope }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => readFilters(params), [params]);
  const [state, setState] = useState<State>();
  const [retry, setRetry] = useState(0);
  const [problem, setProblem] = useState<FilterProblem>();
  const [pickerError, setPickerError] = useState(false);
  const today = useMemo(() => reportingToday(), []);
  const invalid = periodError(filters);
  const requestKey = JSON.stringify([filters, retry]);
  const active = state?.key === requestKey ? state : undefined;
  const report = active && 'result' in active ? active.result : undefined;
  const error = active && 'error' in active ? active.error : undefined;
  const firstRow = report?.content[0];

  useEffect(() => {
    if (invalid) return;
    const controller = new AbortController();
    getOperationsReport(scope, { ...filters, size: PAGE_SIZE }, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setState({ key: requestKey, result });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        const status = failure instanceof ApiClientError ? failure.status : undefined;
        setState({
          key: requestKey,
          error: status === 403 ? 'denied' : status === 400 ? 'requestPeriod' : 'loadError',
        });
      });
    return () => controller.abort();
  }, [filters, invalid, requestKey, scope]);

  /** Applies a change at once. Status words carry their own period rules, as before. */
  function change(changes: Partial<Query>) {
    const next: Query = { ...filters, ...changes };
    next.asOf =
      next.status === filters.status && instantIsValid(filters.asOf) ? filters.asOf : undefined;
    if (next.status === 'ON_SALE_NOW' && !next.asOf) next.asOf = new Date().toISOString();
    if (next.status === 'UPCOMING' && !next.from && !next.to) {
      const start = next.asOf ? Date.parse(next.asOf) : Date.now();
      next.from = new Date(start).toISOString();
      next.to = new Date(start + 7 * dayInMs).toISOString();
    }
    const issue = periodError(next);
    setProblem(issue);
    if (issue) return;
    const query = new URLSearchParams(params);
    for (const name of [
      'from',
      'to',
      'asOf',
      'eventId',
      'concertId',
      'performanceId',
      'status',
    ] as const) {
      const value = next[name];
      if (value) query.set(name, value);
      else query.delete(name);
    }
    query.delete('page');
    if (query.toString() === params.toString()) setRetry((value) => value + 1);
    else setParams(query);
  }

  function setPage(index: number) {
    const query = new URLSearchParams(params);
    if (index > 0) query.set('page', String(index));
    else query.delete('page');
    setParams(query);
  }

  const performanceLabel =
    firstRow?.startsAt && filters.performanceId === firstRow.id
      ? t('operations-reports:performanceAt', { date: formatAdminDateTime(firstRow.startsAt) })
      : t('operations-reports:selectedPerformance');
  const hasPeriod = !!(filters.from || filters.to);
  const eventValue = filters.eventId ?? filters.concertId ?? '';
  const chips: FilterChip[] = [
    ...(filters.status
      ? [
          {
            key: 'status',
            label: t(`operations-reports:status_${filters.status}`, {
              defaultValue: filters.status,
            }),
            onRemove: () => change({ status: undefined }),
          },
        ]
      : []),
    ...(filters.performanceId
      ? [
          {
            key: 'performance',
            label: performanceLabel,
            onRemove: () => change({ performanceId: undefined }),
          },
        ]
      : []),
  ];
  const shownProblem = problem ?? invalid ?? (error === 'requestPeriod' ? error : undefined);
  const root = `/${scope}/reports`;

  const syncBadge = (acknowledged: boolean | null) => (
    <Badge tone={acknowledged === null ? 'neutral' : acknowledged ? 'success' : 'warning'}>
      {t(
        acknowledged === null
          ? 'operations-reports:noData'
          : acknowledged
            ? 'operations-reports:synced'
            : 'operations-reports:awaitingSync',
      )}
    </Badge>
  );

  const columns: DataTableColumn<OperationsPerformanceRow>[] = [
    {
      key: 'event',
      header: t('operations-reports:concert'),
      cell: (row) => (
        <span className="reports-primary">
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
      key: 'status',
      header: t('operations-reports:status'),
      cell: (row) => {
        const status = reportStatuses.find((value) => value === row.status);
        return (
          <span className="reports-badges">
            <Badge tone={status ? statusTone[status] : 'neutral'}>
              {status ? t(`operations-reports:status_${status}`) : row.status}
            </Badge>
            {row.salesSuspended ? (
              <Badge tone="warning">{t('operations-reports:salesSuspended')}</Badge>
            ) : null}
          </span>
        );
      },
    },
    {
      key: 'publication',
      header: t('operations-reports:publication'),
      cell: (row) =>
        row.publicationStatus ? (
          <Badge tone={reviewTone[row.publicationStatus] ?? 'neutral'}>
            {t(`operations-reports:review_${row.publicationStatus}`, {
              defaultValue: row.publicationStatus,
            })}
          </Badge>
        ) : (
          <Badge>{t('operations-reports:noData')}</Badge>
        ),
    },
    {
      key: 'ticketSync',
      header: t('operations-reports:ticketSync'),
      cell: (row) => syncBadge(row.ticketingAcknowledged),
    },
    {
      key: 'checkinSync',
      header: t('operations-reports:checkinSync'),
      cell: (row) => syncBadge(row.checkinAcknowledged),
    },
  ];

  if (error === 'denied')
    return (
      <GrantAccessState
        grants={['EVENTS']}
        title={t('shared:accessReportTitle')}
        description={t('operations-reports:operationsAccess')}
        switchTo="/organizer/reports?view=operations"
      />
    );

  return (
    <div className="reports-body">
      <section aria-label={t('operations-reports:operationalReport')} className="reports-filters">
        <FilterBar
          chips={chips}
          onClearAll={() => change({ status: undefined, performanceId: undefined })}
        >
          <ReportPeriodPicker
            variant="range"
            from={zoneDay(filters.from)}
            to={zoneDay(filters.to, true)}
            today={today}
            empty={t('operations-reports:anyTime')}
            invalid={!!invalid}
            extraValidate={(range) =>
              Date.parse(`${shiftDate(range.to, 1)}T00:00:00Z`) -
                Date.parse(`${range.from}T00:00:00Z`) >
              366 * dayInMs
                ? t('operations-reports:rangeTooLong')
                : undefined
            }
            onApply={(range) =>
              change({
                from: `${range.from}T00:00:00+07:00`,
                to: `${shiftDate(range.to, 1)}T00:00:00+07:00`,
              })
            }
          />
          {hasPeriod ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => change({ from: undefined, to: undefined })}
            >
              {t('operations-reports:clearPeriod')}
            </Button>
          ) : null}
          <label className="reports-field">
            <span>{t('operations-reports:status')}</span>
            <WorkspaceSelect
              label={t('operations-reports:status')}
              value={filters.status ?? ''}
              onChange={(status) => change({ status: status || undefined })}
              options={[
                { value: '', label: t('operations-reports:allStatuses') },
                ...reportStatuses.map((status) => ({
                  value: status,
                  label: t(`operations-reports:status_${status}`),
                })),
              ]}
            />
          </label>
          <label className="reports-field">
            <span>{t('operations-reports:concert')}</span>
            <ReportEventPicker
              label={t('operations-reports:concert')}
              allLabel={t('operations-reports:allConcerts')}
              placeholder={t('operations-reports:searchConcerts')}
              value={eventValue}
              selectedTitle={firstRow && eventValue ? firstRow.title : undefined}
              onError={setPickerError}
              load={(term, signal) =>
                getOperationsEvents(scope, { query: term, size: 50 }, signal).then((page) =>
                  page.content.map(({ id, title }) => ({ id, title })),
                )
              }
              onChange={(id) =>
                change({ eventId: id || undefined, concertId: undefined, performanceId: undefined })
              }
            />
          </label>
        </FilterBar>
        <p className="reports-note">{t('operations-reports:periodNote')}</p>
        {filters.status === 'UPCOMING' && !hasPeriod ? (
          <p className="reports-note">{t('operations-reports:upcomingPeriod')}</p>
        ) : null}
        {filters.asOf && instantIsValid(filters.asOf) ? (
          <p className="reports-note">
            {t('operations-reports:asOf', { date: formatAdminDateTime(filters.asOf) })}
          </p>
        ) : null}
        {shownProblem ? (
          <Callout tone="warning" role="alert" title={t(`operations-reports:${shownProblem}`)} />
        ) : null}
        {pickerError ? (
          <p className="reports-note" role="status">
            {t('operations-reports:concertsError')}
          </p>
        ) : null}
      </section>
      {error === 'loadError' ? (
        <div role="alert">
          <EmptyState
            title={t('operations-reports:loadError')}
            action={
              <Button
                size="sm"
                onClick={() => {
                  setState(undefined);
                  setRetry((value) => value + 1);
                }}
              >
                {t('operations-reports:retry')}
              </Button>
            }
          />
        </div>
      ) : invalid || error === 'requestPeriod' ? null : (
        <DataTable
          caption={t('operations-reports:results')}
          columns={columns}
          rows={report?.content ?? []}
          rowKey={(row) => row.id}
          getRowHref={(row) => performancePath(row, scope, `${root}?${params}`)}
          loading={!report}
          filtered={!!(hasPeriod || filters.status || eventValue || filters.performanceId)}
          empty={<p>{t('operations-reports:empty')}</p>}
          filteredEmpty={<p>{t('operations-reports:empty')}</p>}
          onClearFilters={() =>
            change({
              from: undefined,
              to: undefined,
              status: undefined,
              eventId: undefined,
              concertId: undefined,
              performanceId: undefined,
            })
          }
          pagination={{
            page: filters.page,
            size: PAGE_SIZE,
            total: report?.totalElements ?? 0,
            onPageChange: setPage,
          }}
        />
      )}
    </div>
  );
}
