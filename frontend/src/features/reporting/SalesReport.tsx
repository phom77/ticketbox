import {
  Banknote,
  Download,
  Percent,
  ReceiptText,
  RefreshCw,
  Ticket,
  Undo2,
  Users,
} from 'lucide-react';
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
import { useToast } from '../../components/feedback/toast-context';
import { InfoTip } from '../../components/InfoTip';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import {
  BarChart,
  Button,
  Callout,
  Card,
  EmptyState,
  FilterBar,
  KpiCard,
  SegmentedControl,
  type FilterChip,
} from '../../components/ui';
import { compactNumber, formatCompactMoney } from '../../data/formatters';
import { useOrganization } from '../organizations/OrganizationProvider';
import { zoneLabel } from '../organizations/timezones';
import { BreakdownTabs } from './BreakdownTabs';
import { CurrencyNote } from './CurrencyNote';
import { relativeChange } from './relativeChange';
import { ReportEventPicker } from './ReportEventPicker';
import { ReportPeriodPicker } from './ReportPeriodPicker';
import { usePeriodMessage } from './periodMessage';
import {
  allowedGroupings,
  bucketPoints,
  dayLabel,
  formatPercent,
  integer,
  startTime,
} from './salesFormat';
import {
  defaultGrouping,
  periodDays,
  periodError,
  presetRange,
  reportingToday,
} from './salesPeriod';
import { useDisplayMoney, type DisplayMoney } from './useDisplayMoney';
import './reporting.css';
import './reports.css';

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
  const periodMessage = usePeriodMessage();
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
      getSalesSummary(scope, controller.signal, { compare: 'previous' }),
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
    } catch {
      if (!controller.signal.aborted) toast.error(t('operations-reports:salesExportError'));
    } finally {
      if (!controller.signal.aborted) setExporting(undefined);
    }
  }
  useEffect(() => () => exportRequest.current?.abort(), []);

  const chosenEvent = events.find((event) => event.eventId === eventId);
  const performances = chosenEvent
    ? chosenEvent.performances.map((p) => ({
        id: p.id,
        label: p.title,
        startsAt: p.startsAt as string | undefined,
        zone: p.timezone,
      }))
    : performanceOptions.map((row) => ({
        id: row.performanceId ?? '',
        label: row.label ?? '',
        startsAt: row.startsAt,
        zone: loaded?.summary.timezone ?? 'Asia/Ho_Chi_Minh',
      }));
  const performanceLabel = (row: (typeof performances)[number]) =>
    row.startsAt ? `${row.label} · ${startTime(row.startsAt, row.zone)}` : row.label;
  const eventTitle = loaded?.summary.scope.name ?? chosenEvent?.title;
  const chips: FilterChip[] = [
    ...(eventId
      ? [
          {
            key: 'event',
            label: eventTitle ?? t('operations-reports:salesEvent'),
            onRemove: () =>
              update({ eventId: undefined, performanceId: undefined, groupBy: undefined }),
          },
        ]
      : []),
    ...(performanceId
      ? [
          {
            key: 'performance',
            label:
              performances.filter((row) => row.id === performanceId).map(performanceLabel)[0] ??
              t('operations-reports:salesPerformance'),
            onRemove: () => update({ performanceId: undefined, groupBy: undefined }),
          },
        ]
      : []),
  ];

  return (
    <div className="reports-body">
      <section aria-label={t('operations-reports:salesFilters')} className="reports-filters">
        <FilterBar
          chips={chips}
          onClearAll={() =>
            update({ eventId: undefined, performanceId: undefined, groupBy: undefined })
          }
        >
          <ReportPeriodPicker
            from={from}
            to={to}
            today={today}
            invalid={!!error}
            onApply={(range) => update({ ...range, groupBy: undefined })}
          />
          <label className="reports-field">
            <span>{t('operations-reports:salesEvent')}</span>
            <ReportEventPicker
              label={t('operations-reports:salesEvent')}
              allLabel={t('operations-reports:salesAllEvents')}
              placeholder={t('operations-reports:salesSearchEvents')}
              value={eventId}
              selectedTitle={eventTitle}
              onError={setEventsError}
              load={(term, signal) =>
                getSalesEvents(term || undefined, 50, signal).then((page) => {
                  setEvents(page.content);
                  return page.content.map((event) => ({ id: event.eventId, title: event.title }));
                })
              }
              onChange={(id) =>
                update({ eventId: id || undefined, performanceId: undefined, groupBy: undefined })
              }
            />
          </label>
          {eventId ? (
            <label className="reports-field">
              <span>{t('operations-reports:salesPerformance')}</span>
              <WorkspaceSelect
                label={t('operations-reports:salesPerformance')}
                value={performanceId}
                onChange={(id) => update({ performanceId: id || undefined, groupBy: undefined })}
                options={[
                  { value: '', label: t('operations-reports:salesAllPerformances') },
                  ...performances.map((row) => ({ value: row.id, label: performanceLabel(row) })),
                ]}
              />
            </label>
          ) : null}
        </FilterBar>
        {eventsError ? (
          <p className="reports-note" role="status">
            {t('operations-reports:salesEventsError')}
          </p>
        ) : null}
        {error ? <Callout tone="warning" role="alert" title={periodMessage(error)} /> : null}
      </section>

      {error ? null : !current ? (
        <p role="status">{t('operations-reports:salesLoading')}</p>
      ) : !loaded ? (
        <div role="alert">
          <EmptyState
            icon={<RefreshCw size={22} aria-hidden="true" />}
            title={t(`operations-reports:salesError_${(current as { error: string }).error}`)}
            action={
              (current as { error: string }).error === 'denied' ? (
                <Link to="/organizer" className="tb-button tb-button-secondary tb-button-sm">
                  <span>{t('operations-reports:backToDashboard')}</span>
                </Link>
              ) : (
                <Button
                  size="sm"
                  icon={<RefreshCw size={16} aria-hidden="true" />}
                  onClick={() => {
                    setState(undefined);
                    setAttempt((value) => value + 1);
                  }}
                >
                  {t('operations-reports:salesRetry')}
                </Button>
              )
            }
          />
        </div>
      ) : (
        <SalesBody
          loaded={loaded}
          finance={finance}
          days={days}
          display={display}
          exporting={exporting}
          onExport={(format) => void download(format)}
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
  exporting,
  onExport,
  onGrouping,
}: {
  loaded: Loaded;
  finance: boolean;
  days: number;
  display: DisplayMoney;
  exporting?: 'csv' | 'pdf';
  onExport: (format: 'csv' | 'pdf') => void;
  onGrouping: (value: SalesGrouping) => void;
}) {
  const { t } = useTranslation();
  const organization = useOrganization();
  const { summary, trend, performances, offers } = loaded;
  const previous = summary.previous;
  const hasMoney = finance && summary.netSales !== undefined;
  const canChangeZone = !!organization?.selected?.grants.includes('MEMBERS');
  const money = (value: number | undefined) => display.format(value ?? 0);
  const points = bucketPoints(trend.buckets, trend.groupBy);
  const chartTitle = t('operations-reports:salesTrend');

  return (
    <>
      <div className="reports-caption-row">
        <p className="reports-note reports-caption">
          {t('operations-reports:salesCaption', {
            from: dayLabel(summary.from),
            to: dayLabel(summary.to),
            zone: zoneLabel(summary.timezone),
          })}
          <InfoTip label={t('operations-reports:salesCaptionInfoLabel')}>
            {t('operations-reports:salesTimezone', { zone: zoneLabel(summary.timezone) })}
          </InfoTip>
          {canChangeZone && summary.scope.type !== 'PERFORMANCE' ? (
            <Link to="/organizer/settings?section=reporting">
              {t('operations-reports:salesTimezoneSettings')}
            </Link>
          ) : null}
        </p>
        {finance ? (
          <div className="reports-actions">
            {(['csv', 'pdf'] as const).map((format) => (
              <Button
                key={format}
                size="sm"
                icon={<Download size={16} aria-hidden="true" />}
                disabled={!!exporting}
                onClick={() => onExport(format)}
              >
                {t(`operations-reports:salesExport_${format}`)}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      <CurrencyNote display={display} />
      {summary.provisional ? (
        <Callout
          tone="info"
          role="status"
          title={t('operations-reports:salesProvisionalRow')}
          description={t('operations-reports:salesProvisional')}
        />
      ) : null}

      <div
        className="reports-kpis"
        data-wide=""
        role="group"
        aria-label={t('operations-reports:salesSummary')}
      >
        {hasMoney ? (
          <>
            <KpiCard
              icon={<Banknote size={18} />}
              accent="green"
              label={t('operations-reports:salesNet')}
              value={money(summary.netSales)}
              change={relativeChange(summary.netSales, previous?.netSales)}
            />
            <KpiCard
              icon={<Banknote size={18} />}
              label={t('operations-reports:salesGross')}
              value={money(summary.grossSales)}
              change={relativeChange(summary.grossSales, previous?.grossSales)}
            />
            <KpiCard
              icon={<Undo2 size={18} />}
              label={t('operations-reports:salesRefunds')}
              value={money(summary.refunds)}
              change={relativeChange(summary.refunds, previous?.refunds)}
              lowerIsBetter
            />
          </>
        ) : null}
        <KpiCard
          icon={<Ticket size={18} />}
          accent="violet"
          label={t('operations-reports:salesNetTickets')}
          value={integer.format(summary.netTickets)}
          change={relativeChange(summary.netTickets, previous?.netTickets)}
        />
        <KpiCard
          icon={<Users size={18} />}
          label={t('operations-reports:salesTicketsSold')}
          value={integer.format(summary.ticketsSold)}
          change={relativeChange(summary.ticketsSold, previous?.ticketsSold)}
        />
        <KpiCard
          icon={<Undo2 size={18} />}
          label={t('operations-reports:salesTicketsRefunded')}
          value={integer.format(summary.ticketsRefunded)}
          change={relativeChange(summary.ticketsRefunded, previous?.ticketsRefunded)}
          lowerIsBetter
        />
        <KpiCard
          icon={<ReceiptText size={18} />}
          label={t('operations-reports:salesOrders')}
          value={integer.format(summary.orders)}
          change={relativeChange(summary.orders, previous?.orders)}
        />
        {summary.sellThrough !== undefined ? (
          <KpiCard
            icon={<Percent size={18} />}
            label={t('operations-reports:salesSellThrough')}
            value={formatPercent(summary.sellThrough)}
            hint={
              summary.capacity !== undefined
                ? t('operations-reports:salesCapacityNote', {
                    capacity: integer.format(summary.capacity),
                  })
                : undefined
            }
          />
        ) : null}
      </div>

      <Card
        title={chartTitle}
        action={
          <SegmentedControl
            label={t('operations-reports:salesGroupBy')}
            value={trend.groupBy}
            onChange={onGrouping}
            options={allowedGroupings(days).map((option) => ({
              value: option,
              label: t(`operations-reports:salesGroup_${option}`),
            }))}
          />
        }
      >
        {points.length === 0 ? (
          <p className="reports-note">{t('operations-reports:salesEmpty')}</p>
        ) : (
          <BarChart
            label={chartTitle}
            categories={points.map((point) => point.label)}
            axisLabels={points.map((point) => point.axis)}
            series={
              hasMoney
                ? [
                    {
                      key: 'net',
                      label: t('operations-reports:salesNet'),
                      tone: 'chart-1',
                      values: trend.buckets.map((bucket) => display.convert(bucket.netSales ?? 0)),
                      format: display.formatConverted,
                    },
                    {
                      key: 'tickets',
                      label: t('operations-reports:salesNetTickets'),
                      tone: 'chart-2',
                      type: 'line',
                      axis: 'secondary',
                      values: trend.buckets.map((bucket) => bucket.netTickets),
                      format: integer.format,
                    },
                  ]
                : [
                    {
                      key: 'tickets',
                      label: t('operations-reports:salesNetTickets'),
                      tone: 'chart-1',
                      values: trend.buckets.map((bucket) => bucket.netTickets),
                      format: integer.format,
                    },
                  ]
            }
            formatValue={integer.format}
            formatAxis={
              hasMoney ? (value) => formatCompactMoney(value, display.currency) : undefined
            }
            formatSecondaryAxis={(value) => compactNumber.format(value)}
            height={280}
          />
        )}
      </Card>

      <BreakdownTabs
        label={t('operations-reports:salesBreakdowns')}
        display={display}
        finance={hasMoney}
        zone={summary.timezone}
        tabs={[
          {
            id: 'performance',
            label: t('operations-reports:salesByPerformance'),
            first: t('operations-reports:salesColPerformance'),
            rows: performances.rows,
            sellThrough: true,
          },
          ...(summary.scope.type !== 'ORGANIZATION' && offers
            ? [
                {
                  id: 'offer',
                  label: t('operations-reports:salesByOffer'),
                  first: t('operations-reports:salesColTicketType'),
                  rows: offers.rows,
                },
              ]
            : []),
        ]}
      />
    </>
  );
}
