import {
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ApiClientError, isRequestCanceled } from '../../../api/client';
import {
  getCatalogInsights,
  type CatalogInsights,
  type CatalogInsightsGroupBy,
  type CatalogLifecycle,
} from '../../../api/management/insights';
import { WorkspaceSelect } from '../../../components/WorkspaceSelect';
import { BarChart, Button, Card, EmptyState, KpiCard } from '../../../components/ui';
import type { BadgeTone } from '../../../components/ui/statusTones';
import { bucketLabels, integer } from '../../../features/reporting/salesFormat';
import { periodDays } from '../../../features/reporting/salesPeriod';
import { RankedBars, type RankedItem } from './RankedBars';
import type { AdminReportFilterValues } from './useAdminReportFilters';
import './adminReports.css';

const MAX_DAYS = 366;
const lifecycleOrder: CatalogLifecycle[] = [
  'DRAFT',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'SCHEDULED',
  'ON_SALE',
  'SOLD_OUT',
  'PAST',
  'CANCELLED',
];
const lifecycleTone: Record<CatalogLifecycle, BadgeTone> = {
  DRAFT: 'neutral',
  IN_REVIEW: 'warning',
  CHANGES_REQUESTED: 'danger',
  SCHEDULED: 'info',
  ON_SALE: 'success',
  SOLD_OUT: 'warning',
  PAST: 'neutral',
  CANCELLED: 'danger',
};

type State =
  | { key: string; insights: CatalogInsights }
  | { key: string; error: 'load' | 'denied' | 'period' }
  | undefined;

/** Reports › Events: what exists on the platform and how it moves, from Catalog. Money and tickets stay in Sales. */
export function AdminEventsReport({
  filters,
}: {
  filters: Pick<AdminReportFilterValues, 'from' | 'to' | 'error'>;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { from, to, error } = filters;
  const days = error ? 1 : periodDays(from, to);
  const tooLong = days > MAX_DAYS;
  const requested = params.get('groupBy');
  const groupBy: CatalogInsightsGroupBy =
    requested === 'day' || requested === 'week' ? requested : days <= 92 ? 'day' : 'week';
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>();
  const key = `${from}|${to}|${groupBy}|${attempt}`;

  useEffect(() => {
    if (error || tooLong) return;
    const controller = new AbortController();
    getCatalogInsights({ from, to, groupBy }, controller.signal)
      .then((insights) => {
        if (!controller.signal.aborted) setState({ key, insights });
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted || isRequestCanceled(failure)) return;
        const status = failure instanceof ApiClientError ? failure.status : 0;
        setState({ key, error: status === 403 ? 'denied' : status === 400 ? 'period' : 'load' });
      });
    return () => controller.abort();
  }, [from, to, groupBy, key, error, tooLong]);

  const current = state && state.key === key ? state : undefined;
  const insights = current && 'insights' in current ? current.insights : undefined;
  const failure = tooLong ? 'period' : current && 'error' in current ? current.error : undefined;

  const points = useMemo(
    () => (insights?.series ?? []).map((point) => bucketLabels(point.bucketStart, groupBy)),
    [insights, groupBy],
  );

  if (error) return null;
  if (failure) {
    return (
      <div role="alert">
        <EmptyState
          icon={<RefreshCw size={22} aria-hidden="true" />}
          title={t(`operations-reports:eventsError_${failure}`)}
          action={
            failure === 'period' ? undefined : (
              <Button
                size="sm"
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
    );
  }
  if (!insights) return <p role="status">{t('operations-reports:eventsLoading')}</p>;

  const statuses = (counts: Record<CatalogLifecycle, number>): RankedItem[] =>
    lifecycleOrder.map((status) => ({
      key: status,
      label: t(`operations-reports:catalog_${status}`),
      value: counts[status] ?? 0,
      display: integer.format(counts[status] ?? 0),
      valueText: `${t(`operations-reports:catalog_${status}`)}: ${integer.format(counts[status] ?? 0)}`,
      tone: lifecycleTone[status],
    }));
  const { totals } = insights;
  const activity = t('operations-reports:eventsActivity');

  return (
    <div className="admin-reports-body">
      <p className="admin-reports-note">{t('operations-reports:eventsScope')}</p>
      <div className="admin-reports-kpis" aria-label={t('operations-reports:events')}>
        <KpiCard
          icon={<CalendarDays size={18} />}
          accent="blue"
          label={t('operations-reports:eventsKpiEvents')}
          value={integer.format(totals.events)}
        />
        <KpiCard
          icon={<Layers size={18} />}
          accent="violet"
          label={t('operations-reports:eventsKpiPerformances')}
          value={integer.format(totals.performances)}
        />
        <KpiCard
          icon={<Building2 size={18} />}
          accent="teal"
          label={t('operations-reports:eventsKpiOrganizations')}
          value={integer.format(totals.organizationsWithPublishedEvent)}
        />
        <KpiCard
          icon={<CalendarClock size={18} />}
          accent="green"
          label={t('operations-reports:eventsKpiNext7')}
          value={integer.format(totals.upcomingPerformances.next7Days)}
        />
        <KpiCard
          icon={<CalendarRange size={18} />}
          accent="orange"
          label={t('operations-reports:eventsKpiNext30')}
          value={integer.format(totals.upcomingPerformances.next30Days)}
        />
      </div>
      <div className="admin-reports-section-head">
        <h2 className="admin-reports-section-title">{t('operations-reports:salesTrends')}</h2>
        <label className="admin-reports-field admin-reports-group">
          <span>{t('operations-reports:salesGroupBy')}</span>
          <WorkspaceSelect
            label={t('operations-reports:salesGroupBy')}
            value={groupBy}
            onChange={(next) => {
              const query = new URLSearchParams(params);
              query.set('groupBy', next);
              setParams(query, { replace: true });
            }}
            options={(['day', 'week'] as const).map((option) => ({
              value: option,
              label: t(`operations-reports:salesGroup_${option}`),
            }))}
          />
        </label>
      </div>
      <Card title={activity}>
        <BarChart
          label={activity}
          categories={points.map((point) => point.label)}
          axisLabels={points.map((point) => point.axis)}
          series={[
            {
              key: 'created',
              label: t('operations-reports:eventsCreated'),
              tone: 'chart-1',
              values: insights.series.map((point) => point.eventsCreated),
            },
            {
              key: 'published',
              label: t('operations-reports:eventsPublished'),
              tone: 'chart-2',
              values: insights.series.map((point) => point.eventsPublished),
            },
            {
              key: 'starting',
              label: t('operations-reports:performancesStarting'),
              tone: 'chart-3',
              type: 'line',
              values: insights.series.map((point) => point.performancesStarting),
            },
          ]}
          formatValue={integer.format}
          height={280}
        />
      </Card>
      <div className="admin-reports-grid">
        <Card
          title={t('operations-reports:eventsByLifecycle')}
          description={t('operations-reports:eventsSnapshot')}
        >
          <RankedBars
            label={t('operations-reports:eventsByLifecycle')}
            items={statuses(insights.eventsByLifecycle)}
          />
        </Card>
        <Card
          title={t('operations-reports:performancesByStatus')}
          description={t('operations-reports:eventsSnapshot')}
        >
          <RankedBars
            label={t('operations-reports:performancesByStatus')}
            items={statuses(insights.performancesByStatus)}
          />
        </Card>
      </div>
    </div>
  );
}
