import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getAdminSalesBreakdown,
  getAdminSalesSummary,
  getAdminSalesTrend,
  type SalesSummary,
  type SalesTrend,
} from '../../../api/sales';
import { AdminSection } from '../../../components/admin/AdminSection';
import { DataTable } from '../../../components/admin/DataTable';
import { KpiTile } from '../../../components/admin/KpiTile';
import { bucketPoints, integer } from '../../../features/reporting/salesFormat';
import { presetRange } from '../../../features/reporting/salesPeriod';
import { TrendChart } from '../../../features/reporting/TrendChart';
import { vndDisplay } from '../../../features/reporting/useDisplayMoney';
import { AdminResourceState } from '../AdminResourceState';
import { useAdminResource } from '../useAdminResource';
import type { DashboardPeriod } from './dashboardPeriod';
import { relativeChange } from './relativeChange';

const REFRESH_MS = 60_000;

function Kpis({ summary, trend }: { summary: SalesSummary; trend?: SalesTrend }) {
  const { t } = useTranslation('admin-events');
  const previous = summary.previous;
  const buckets = trend?.buckets ?? [];
  const spark = (pick: (bucket: (typeof buckets)[number]) => number | undefined) => {
    const values = buckets.map((bucket) => pick(bucket) ?? 0);
    return values.length > 1 ? values : undefined;
  };
  return (
    <div className="admin-dash-kpis">
      <KpiTile
        label={t('admin-events:dashboard_netSales')}
        value={vndDisplay.format(summary.netSales ?? 0)}
        change={relativeChange(summary.netSales, previous?.netSales)}
        sparkline={spark((bucket) => bucket.netSales)}
      />
      <KpiTile
        label={t('admin-events:dashboard_tickets')}
        value={integer.format(summary.netTickets)}
        change={relativeChange(summary.netTickets, previous?.netTickets)}
        sparkline={spark((bucket) => bucket.netTickets)}
      />
      <KpiTile
        label={t('admin-events:dashboard_orders')}
        value={integer.format(summary.orders)}
        change={relativeChange(summary.orders, previous?.orders)}
        sparkline={spark((bucket) => bucket.orders)}
      />
      <KpiTile
        label={t('admin-events:dashboard_refunds')}
        value={vndDisplay.format(summary.refunds ?? 0)}
        change={relativeChange(summary.refunds, previous?.refunds)}
        lowerIsBetter
        sparkline={spark((bucket) => bucket.refunds)}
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
      <AdminResourceState resource={summary} retry={retrySummary}>
        {(data) => (
          <Kpis summary={data} trend={trend.status === 'ready' ? trend.data : undefined} />
        )}
      </AdminResourceState>
      <div className="admin-dash-split">
        <AdminSection title={t('admin-events:dashboard_trendTitle')}>
          <AdminResourceState resource={trend} retry={retryTrend}>
            {(data) =>
              data.buckets.length === 0 ? (
                <p className="adm-muted">{t('admin-events:dashboard_trendEmpty')}</p>
              ) : (
                <TrendChart
                  points={bucketPoints(data.buckets, data.groupBy)}
                  money={{
                    convert: vndDisplay.convert,
                    format: vndDisplay.formatConverted,
                    unit: vndDisplay.currency,
                  }}
                />
              )
            }
          </AdminResourceState>
        </AdminSection>
        <AdminSection title={t('admin-events:dashboard_topEvents')}>
          <AdminResourceState resource={events} retry={retryEvents}>
            {(data) => {
              const rows = data.rows
                .filter((row) => row.netTickets > 0 || (row.netSales ?? 0) > 0)
                .sort((a, b) => (b.netSales ?? 0) - (a.netSales ?? 0))
                .slice(0, 5);
              return (
                <DataTable
                  caption={t('admin-events:dashboard_topEvents')}
                  rows={rows}
                  rowKey={(row) => row.eventId ?? row.key ?? row.label ?? ''}
                  getRowHref={(row) =>
                    row.eventId ? `/admin/events/${encodeURIComponent(row.eventId)}` : ''
                  }
                  empty={<p>{t('admin-events:dashboard_topEventsEmpty')}</p>}
                  columns={[
                    {
                      key: 'event',
                      header: t('admin-events:col_event'),
                      cell: (row) => row.label ?? '—',
                    },
                    {
                      key: 'tickets',
                      header: t('admin-events:dashboard_tickets'),
                      align: 'end',
                      cell: (row) => integer.format(row.netTickets),
                    },
                    {
                      key: 'sales',
                      header: t('admin-events:dashboard_netSales'),
                      align: 'end',
                      cell: (row) => vndDisplay.format(row.netSales ?? 0),
                    },
                  ]}
                />
              );
            }}
          </AdminResourceState>
        </AdminSection>
      </div>
    </>
  );
}
