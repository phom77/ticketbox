import { Download, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import {
  exportSalesReport,
  getSalesBreakdown,
  getSalesEvents,
  getSalesSummary,
  getSalesTrend,
  type SalesBreakdown,
  type SalesBreakdownRow,
  type SalesEventOption,
  type SalesGrouping,
  type SalesQuery,
  type SalesSummary,
  type SalesTrend,
} from '../../api/sales';
import { ConcertPicker, type ConcertPickerItem } from '../../components/admin/ConcertPicker';
import { useToast } from '../../components/feedback/toast-context';
import { InfoTip } from '../../components/InfoTip';
import { useOrganization } from '../organizations/OrganizationProvider';
import { CurrencyNote } from './CurrencyNote';
import {
  allowedGroupings,
  bucketPoints,
  dayLabel,
  formatPercent,
  integer,
  startTime,
} from './salesFormat';
import { useDisplayMoney, type DisplayMoney } from './useDisplayMoney';
import {
  defaultGrouping,
  periodDays,
  periodError,
  presetRange,
  reportingToday,
} from './salesPeriod';
import { SalesPeriodControls } from './SalesPeriodControls';
import { KpiTile } from '../../components/admin/KpiTile';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { TrendChart } from './TrendChart';
import './reporting.css';

type Loaded = {
  key: string;
  summary: SalesSummary;
  trend: SalesTrend;
  performances: SalesBreakdown;
  offers?: SalesBreakdown;
};
type State = { key: string; error: 'load' | 'denied' | 'period' | 'notFound' } | Loaded | undefined;

/** Reports › Sales: live sales for the organization, one event or one performance. */
export function SalesReport({ finance }: { finance: boolean }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const today = useMemo(() => reportingToday(), []);
  const eventId = params.get('eventId') ?? '';
  const performanceId = params.get('performanceId') ?? '';
  const defaults = presetRange('last7', today);
  const from = params.get('from') ?? defaults.from;
  const to = params.get('to') ?? defaults.to;
  const error = periodError(from, to);
  const days = error ? 1 : periodDays(from, to);
  // An unknown or out-of-range grouping in the URL is ignored in favour of one that suits the range.
  const requestedGroupBy = params.get('groupBy');
  const groupBy =
    allowedGroupings(days).find((option) => option === requestedGroupBy) ?? defaultGrouping(days);
  const display = useDisplayMoney();
  const [state, setState] = useState<State>();
  const [attempt, setAttempt] = useState(0);
  const [events, setEvents] = useState<SalesEventOption[]>([]);
  const [eventsError, setEventsError] = useState(false);
  const [eventSearch, setEventSearch] = useState('');
  const [performanceOptions, setPerformanceOptions] = useState<SalesBreakdownRow[]>([]);
  const [exporting, setExporting] = useState<'csv' | 'pdf'>();
  const exportRequest = useRef<AbortController>();

  const scope: SalesQuery = useMemo(
    () => ({ from, to, eventId: eventId || undefined, performanceId: performanceId || undefined }),
    [from, to, eventId, performanceId],
  );
  const key = `${eventId}|${performanceId}|${from}|${to}|${groupBy ?? ''}|${attempt}`;

  const update = useCallback(
    (changes: Record<string, string | undefined>) => {
      const next = new URLSearchParams(params);
      for (const [name, value] of Object.entries(changes)) {
        if (value) next.set(name, value);
        else next.delete(name);
      }
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  // Event choices come from Ticketing's own sales events (EVENTS or FINANCE) and follow the search text.
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getSalesEvents(eventSearch.trim() || undefined, 20, controller.signal)
        .then((page) => {
          setEventsError(false);
          setEvents(page.content);
        })
        .catch((failure: unknown) => {
          if (!isRequestCanceled(failure)) setEventsError(true);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [eventSearch]);

  // The performances of the chosen event populate the performance choice.
  useEffect(() => {
    if (!eventId || error) {
      setPerformanceOptions([]);
      return;
    }
    const controller = new AbortController();
    getSalesBreakdown({ eventId, from, to }, 'performance', controller.signal)
      .then((breakdown) => setPerformanceOptions(breakdown.rows))
      .catch(() => undefined);
    return () => controller.abort();
  }, [eventId, from, to, error]);

  useEffect(() => {
    if (error) return;
    const controller = new AbortController();
    const scoped = !!eventId || !!performanceId;
    Promise.all([
      getSalesSummary(scope, controller.signal),
      getSalesTrend(scope, groupBy, controller.signal),
      getSalesBreakdown(scope, 'performance', controller.signal),
      scoped ? getSalesBreakdown(scope, 'offer', controller.signal) : Promise.resolve(undefined),
    ])
      .then(([summary, trend, performances, offers]) => {
        if (!controller.signal.aborted) setState({ key, summary, trend, performances, offers });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        const status = failure instanceof ApiClientError ? failure.status : 0;
        setState({
          key,
          error:
            status === 403
              ? 'denied'
              : status === 404
                ? 'notFound'
                : status === 400
                  ? 'period'
                  : 'load',
        });
      });
    return () => controller.abort();
  }, [scope, groupBy, key, error, eventId, performanceId]);

  const current = state && state.key === key ? state : undefined;
  const loaded = current && 'summary' in current ? current : undefined;
  async function download(format: 'csv' | 'pdf') {
    const controller = new AbortController();
    exportRequest.current?.abort();
    exportRequest.current = controller;
    setExporting(format);
    try {
      const result = await exportSalesReport(
        scope,
        format,
        controller.signal,
        display.currency === 'USD' ? 'USD' : undefined,
      );
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const scopeName = performanceId || eventId || 'all-events';
      anchor.download = result.filename ?? `sales-${scopeName}-${from}-to-${to}.${format}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      if (!controller.signal.aborted) toast.error(t('operations-reports:salesExportError'));
      void failure;
    } finally {
      if (!controller.signal.aborted) setExporting(undefined);
    }
  }
  useEffect(() => () => exportRequest.current?.abort(), []);

  const selectedEvent: ConcertPickerItem | undefined = eventId
    ? {
        id: eventId,
        title: loaded?.summary.scope.name ?? events.find((e) => e.eventId === eventId)?.title ?? '',
      }
    : undefined;
  const pickerItems: ConcertPickerItem[] = events.map((event) => ({
    id: event.eventId,
    title: event.title,
  }));
  const chosenEvent = events.find((event) => event.eventId === eventId);
  return (
    <div className="sales-report">
      <section className="sales-filters" aria-label={t('operations-reports:salesFilters')}>
        <div className="sales-filter-row">
          <div>
            <ConcertPicker
              concerts={pickerItems}
              value={eventId}
              onChange={(id) =>
                update({ eventId: id || undefined, performanceId: undefined, groupBy: undefined })
              }
              label={t('operations-reports:salesEvent')}
              placeholder={t('operations-reports:salesAllEvents')}
              allowAll
              allLabel={t('operations-reports:salesAllEvents')}
              selection={selectedEvent}
              onSearch={setEventSearch}
              searchLabel={t('operations-reports:salesSearchEvents')}
            />
            {eventsError && (
              <p className="sales-note" role="status">
                {t('operations-reports:salesEventsError')}
              </p>
            )}
          </div>
          {eventId && (
            <label className="admin-field">
              <span>{t('operations-reports:salesPerformance')}</span>
              <select
                value={performanceId}
                onChange={(event) =>
                  update({ performanceId: event.target.value || undefined, groupBy: undefined })
                }
              >
                <option value="">{t('operations-reports:salesAllPerformances')}</option>
                {(chosenEvent
                  ? chosenEvent.performances.map((p) => ({
                      id: p.id,
                      label: p.title,
                      startsAt: p.startsAt as string | undefined,
                      zone: p.timezone,
                    }))
                  : performanceOptions.map((row) => ({
                      id: row.performanceId,
                      label: row.label,
                      startsAt: row.startsAt,
                      zone: loaded?.summary.timezone ?? 'Asia/Ho_Chi_Minh',
                    }))
                ).map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.startsAt
                      ? `${row.label} · ${startTime(row.startsAt, row.zone)}`
                      : row.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <SalesPeriodControls
          from={from}
          to={to}
          today={today}
          onApply={(range) => update({ ...range, groupBy: undefined })}
          actions={
            finance && (
              <div className="sales-actions">
                {(['csv', 'pdf'] as const).map((format) => (
                  <button
                    key={format}
                    className="admin-secondary-action"
                    type="button"
                    disabled={!!exporting || !loaded}
                    onClick={() => void download(format)}
                  >
                    <Download size={16} aria-hidden />
                    {t(`operations-reports:salesExport_${format}`)}
                  </button>
                ))}
              </div>
            )
          }
        />
      </section>

      {error ? null : !current ? (
        <p role="status">{t('operations-reports:salesLoading')}</p>
      ) : !loaded ? (
        <div className="state-panel" role="alert">
          <p>{t(`operations-reports:salesError_${(current as { error: string }).error}`)}</p>
          {(current as { error: string }).error === 'denied' ? (
            <Link to="/organizer" className="admin-secondary-action">
              {t('operations-reports:backToDashboard')}
            </Link>
          ) : (
            <button
              className="admin-secondary-action"
              type="button"
              onClick={() => {
                setState(undefined);
                setAttempt((value) => value + 1);
              }}
            >
              <RefreshCw size={16} aria-hidden /> {t('operations-reports:salesRetry')}
            </button>
          )}
        </div>
      ) : (
        <SalesBody
          loaded={loaded}
          finance={finance}
          days={days}
          display={display}
          onGrouping={(next) => update({ groupBy: next })}
        />
      )}
    </div>
  );
}

function SalesBody({
  loaded,
  finance,
  days,
  display,
  onGrouping,
}: {
  loaded: Loaded;
  finance: boolean;
  days: number;
  display: DisplayMoney;
  onGrouping: (value: SalesGrouping) => void;
}) {
  const { t } = useTranslation();
  const { summary, trend, performances, offers } = loaded;
  const chosenScope = summary.scope.type !== 'ORGANIZATION';

  return (
    <>
      <SalesHeadline
        summary={summary}
        trend={trend}
        days={days}
        display={display}
        onGrouping={onGrouping}
        zoneLink
      />
      <BreakdownTable
        title={t('operations-reports:salesByPerformance')}
        first={t('operations-reports:salesColPerformance')}
        rows={performances.rows}
        finance={finance}
        display={display}
        zone={summary.timezone}
        sellThrough
      />
      {chosenScope && offers && (
        <BreakdownTable
          title={t('operations-reports:salesByOffer')}
          first={t('operations-reports:salesColTicketType')}
          rows={offers.rows}
          finance={finance}
          display={display}
          zone={summary.timezone}
        />
      )}
    </>
  );
}

/** Caption, summary tiles and trend: shared by the organizer and the admin sales views. */
export function SalesHeadline({
  summary,
  trend,
  days,
  display,
  onGrouping,
  zoneLink = false,
}: {
  summary: SalesSummary;
  trend: SalesTrend;
  days: number;
  display: DisplayMoney;
  onGrouping: (value: SalesGrouping) => void;
  /** Offer the organization's reporting-zone settings (organizer view only). */
  zoneLink?: boolean;
}) {
  const { t } = useTranslation();
  const organization = useOrganization();
  const canChangeZone = zoneLink && !!organization?.selected?.grants.includes('MEMBERS');
  return (
    <>
      <p className="sales-note sales-caption">
        {t('operations-reports:salesCaption', {
          from: dayLabel(summary.from),
          to: dayLabel(summary.to),
          zone: summary.timezone,
        })}
        <InfoTip label={t('operations-reports:salesCaptionInfoLabel')}>
          {t('operations-reports:salesTimezone', { zone: summary.timezone })}
        </InfoTip>
        {canChangeZone && summary.scope.type !== 'PERFORMANCE' && (
          <Link to="/organizer/settings?section=reporting">
            {t('operations-reports:salesTimezoneSettings')}
          </Link>
        )}
      </p>
      <CurrencyNote display={display} />
      {summary.provisional && (
        <p className="sales-provisional" role="note">
          {t('operations-reports:salesProvisional')}
        </p>
      )}
      <section className="sales-summary" aria-label={t('operations-reports:salesSummary')}>
        {summary.netSales !== undefined && (
          <div className="sales-kpis sales-kpis-money">
            <Metric
              label={t('operations-reports:salesNet')}
              value={display.format(summary.netSales)}
              emphasis
            />
            {summary.grossSales !== undefined && (
              <Metric
                label={t('operations-reports:salesGross')}
                value={display.format(summary.grossSales)}
              />
            )}
            {summary.refunds !== undefined && (
              <Metric
                label={t('operations-reports:salesRefunds')}
                value={display.format(summary.refunds)}
              />
            )}
          </div>
        )}
        <div className="sales-kpis">
          <Metric
            label={t('operations-reports:salesNetTickets')}
            value={integer.format(summary.netTickets)}
          />
          <Metric
            label={t('operations-reports:salesTicketsSold')}
            value={integer.format(summary.ticketsSold)}
          />
          <Metric
            label={t('operations-reports:salesTicketsRefunded')}
            value={integer.format(summary.ticketsRefunded)}
          />
          <Metric
            label={t('operations-reports:salesOrders')}
            value={integer.format(summary.orders)}
          />
          {summary.sellThrough !== undefined && (
            <Metric
              label={t('operations-reports:salesSellThrough')}
              value={formatPercent(summary.sellThrough)}
              note={
                summary.capacity !== undefined
                  ? t('operations-reports:salesCapacityNote', {
                      capacity: integer.format(summary.capacity),
                    })
                  : undefined
              }
            />
          )}
        </div>
      </section>
      <section className="sales-section" aria-labelledby="sales-trend-heading">
        <TrendChart
          points={bucketPoints(trend.buckets, trend.groupBy)}
          money={{
            convert: display.convert,
            format: display.formatConverted,
            unit: display.currency,
            approximate: display.currency === 'USD',
          }}
          title={<h2 id="sales-trend-heading">{t('operations-reports:salesTrend')}</h2>}
          actions={
            <div className="sales-group-by">
              <span>{t('operations-reports:salesGroupBy')}</span>
              <WorkspaceSelect
                label={t('operations-reports:salesGroupBy')}
                value={trend.groupBy}
                onChange={(next) => onGrouping(next as SalesGrouping)}
                options={allowedGroupings(days).map((option) => ({
                  value: option,
                  label: t(`operations-reports:salesGroup_${option}`),
                }))}
              />
            </div>
          }
        />
      </section>
    </>
  );
}

export function Metric({
  label,
  value,
  note,
  emphasis = false,
}: {
  label: string;
  value: string;
  note?: string;
  emphasis?: boolean;
}) {
  return (
    <KpiTile
      label={label}
      value={<span className="money-figure">{value}</span>}
      footnote={note}
      emphasis={emphasis}
    />
  );
}

export function BreakdownTable({
  title,
  first,
  rows,
  finance,
  display,
  zone,
  sellThrough = false,
  pageSize,
  bare = false,
}: {
  /** Rows per page; omit to show every row. */
  pageSize?: number;
  /** Render only the table, for use inside a card that supplies the title. */
  bare?: boolean;
  title: string;
  first: string;
  rows: SalesBreakdownRow[];
  finance: boolean;
  display: DisplayMoney;
  zone: string;
  sellThrough?: boolean;
}) {
  const { t } = useTranslation();
  const [page, setPage] = useState(0);
  const pages = pageSize ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1;
  const current = Math.min(page, pages - 1);
  const shown = pageSize ? rows.slice(current * pageSize, (current + 1) * pageSize) : rows;
  const Wrapper = bare ? 'div' : 'section';
  return (
    <Wrapper className="sales-section" aria-label={bare ? undefined : title}>
      {bare ? null : <h2 className="sales-section-title">{title}</h2>}
      {rows.length === 0 ? (
        <p className="sales-note">{t('operations-reports:salesEmpty')}</p>
      ) : (
        <div className="sales-table-wrap">
          <table className="sales-table">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                <th scope="col">{first}</th>
                <th scope="col">{t('operations-reports:salesColSold')}</th>
                <th scope="col">{t('operations-reports:salesColRefunded')}</th>
                <th scope="col">{t('operations-reports:salesColNet')}</th>
                <th scope="col">{t('operations-reports:salesColOrders')}</th>
                {sellThrough && <th scope="col">{t('operations-reports:salesColSellThrough')}</th>}
                {finance && <th scope="col">{t('operations-reports:salesColGross')}</th>}
                {finance && <th scope="col">{t('operations-reports:salesColRefunds')}</th>}
                {finance && <th scope="col">{t('operations-reports:salesColNetSales')}</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={`${row.performanceId ?? ''}-${row.key ?? ''}-${row.label}`}>
                  <th scope="row">
                    {row.label}
                    {(row.detail || row.performanceTitle || row.startsAt) && (
                      <small>
                        {[
                          row.detail,
                          row.performanceTitle,
                          row.startsAt && startTime(row.startsAt, zone),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    )}
                    {row.provisional && (
                      <span className="status-badge badge-warning sales-badge">
                        {t('operations-reports:salesProvisionalRow')}
                      </span>
                    )}
                  </th>
                  <td>{integer.format(row.ticketsSold)}</td>
                  <td>{integer.format(row.ticketsRefunded)}</td>
                  <td>{integer.format(row.netTickets)}</td>
                  <td>{integer.format(row.orders)}</td>
                  {sellThrough && (
                    <td>{row.sellThrough === undefined ? '' : formatPercent(row.sellThrough)}</td>
                  )}
                  {finance && <td>{display.format(row.grossSales ?? 0)}</td>}
                  {finance && <td>{display.format(row.refunds ?? 0)}</td>}
                  {finance && <td>{display.format(row.netSales ?? 0)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pageSize && rows.length > pageSize ? (
        <nav
          className="sales-pager"
          aria-label={t('operations-reports:salesPagination', { title })}
        >
          <span aria-live="polite">
            {t('operations-reports:salesPageRange', {
              from: current * pageSize + 1,
              to: Math.min(rows.length, (current + 1) * pageSize),
              total: rows.length,
            })}
          </span>
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
          >
            {t('operations-reports:salesPrevious')}
          </button>
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            disabled={current >= pages - 1}
            onClick={() => setPage(current + 1)}
          >
            {t('operations-reports:salesNext')}
          </button>
        </nav>
      ) : null}
    </Wrapper>
  );
}
