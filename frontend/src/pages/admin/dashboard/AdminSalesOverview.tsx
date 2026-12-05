import { Banknote, ReceiptText, Ticket, Undo2 } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getAdminSalesBreakdown,
  getAdminSalesSummary,
  getAdminSalesTrend,
  type SalesSummary,
} from '../../../api/sales';
import { formatCompactMoney } from '../../../data/formatters';
import { BarChart, Card, KpiCard, List, ListItem, Thumbnail } from '../../../components/ui';
import { bucketPoints, integer } from '../../../features/reporting/salesFormat';
import { presetRange } from '../../../features/reporting/salesPeriod';
import { vndDisplay } from '../../../features/reporting/useDisplayMoney';
import { ResourceView } from '../ResourceView';
import { useAdminResource } from '../useAdminResource';
import type { DashboardPeriod } from './dashboardPeriod';
import { relativeChange } from './relativeChange';

const REFRESH_MS = 60_000;

function Kpis({ summary }: { summary: SalesSummary }) {
  const { t } = useTranslation('admin-events');
  const previous = summary.previous;
  return (
    <div className="adm-kpis">
      <KpiCard
        icon={<Banknote size={18} />}
        label={t('admin-events:dashboard_netSales')}
        value={vndDisplay.format(summary.netSales ?? 0)}
        change={relativeChange(summary.netSales, previous?.netSales)}
      />
      <KpiCard
        icon={<Ticket size={18} />}
        label={t('admin-events:dashboard_tickets')}
        value={integer.format(summary.netTickets)}
        change={relativeChange(summary.netTickets, previous?.netTickets)}
      />
      <KpiCard
        icon={<ReceiptText size={18} />}
        label={t('admin-events:dashboard_orders')}
        value={integer.format(summary.orders)}
        change={relativeChange(summary.orders, previous?.orders)}
      />
      <KpiCard
        icon={<Undo2 size={18} />}
        label={t('admin-events:dashboard_refunds')}
        value={vndDisplay.format(summary.refunds ?? 0)}
        change={relativeChange(summary.refunds, previous?.refunds)}
        lowerIsBetter
      />
    </div>
  );
}

/** KPI row, sales trend and top events for the chosen period. Data refreshes quietly in the background. */
export function AdminSalesOverview({ period }: { period: DashboardPeriod }) {
  const { t } = useTranslation('admin-events');
  const range = useMemo(() => presetRange(period), [period]);
  const key = period + range.from + range.to;
  const [summary, retrySummary] = useAdminResource(
    (signal) => getAdminSalesSummary(range, signal, { compare: 'previous' }),
    key + ':summary',
    REFRESH_MS,
  );
  const [trend, retryTrend] = useAdminResource(
    (signal) => getAdminSalesTrend(range, period === 'today' ? 'hour' : 'day', signal),
    key + ':trend',
    REFRESH_MS,
  );
  const [events, retryEvents] = useAdminResource(
    (signal) => getAdminSalesBreakdown(range, 'event', signal),
    key + ':events',
    REFRESH_MS,
  );

  return (
    <>
      <ResourceView resource={summary} retry={retrySummary}>
        {(data) => <Kpis summary={data} />}
      </ResourceView>
      <div className="adm-split">
        <Card title={t('admin-events:dashboard_trendTitle')}>
          <ResourceView resource={trend} retry={retryTrend}>
            {(data) => {
              if (data.buckets.length === 0)
                return <p className="adm-muted">{t('admin-events:dashboard_trendEmpty')}</p>;
              const points = bucketPoints(data.buckets, data.groupBy);
              return (
                <BarChart
                  label={t('admin-events:dashboard_trendTitle')}
                  categories={points.map((point) => point.label)}
                  axisLabels={points.map((point) => point.axis)}
                  series={[
                    {
                      key: 'sales',
                      label: t('admin-events:dashboard_netSales'),
                      tone: 'chart-1',
                      values: points.map((point) => vndDisplay.convert(point.revenue ?? 0)),
                    },
                  ]}
                  formatValue={vndDisplay.formatConverted}
                  formatAxis={(value) => formatCompactMoney(value, vndDisplay.currency)}
                  height={240}
                />
              );
            }}
          </ResourceView>
        </Card>
        <Card title={t('admin-events:dashboard_topEvents')}>
          <ResourceView resource={events} retry={retryEvents}>
            {(data) => {
              const rows = data.rows
                .filter((row) => row.netTickets > 0 || (row.netSales ?? 0) > 0)
                .sort((a, b) => (b.netSales ?? 0) - (a.netSales ?? 0))
                .slice(0, 5);
              if (rows.length === 0)
                return <p className="adm-muted">{t('admin-events:dashboard_topEventsEmpty')}</p>;
              return (
                <List label={t('admin-events:dashboard_topEvents')}>
                  {rows.map((row) => (
                    <ListItem
                      key={row.eventId ?? row.key ?? row.label}
                      media={<Thumbnail alt="" fallback={row.label ?? '?'} />}
                      title={row.label ?? '—'}
                      meta={t('admin-events:dashboard_ticketCount', {
                        count: row.netTickets,
                        value: integer.format(row.netTickets),
                      })}
                      trailing={vndDisplay.format(row.netSales ?? 0)}
                      to={
                        row.eventId ? `/admin/events/${encodeURIComponent(row.eventId)}` : undefined
                      }
                    />
                  ))}
                </List>
              );
            }}
          </ResourceView>
        </Card>
      </div>
    </>
  );
}
