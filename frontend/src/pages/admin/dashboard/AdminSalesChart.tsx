import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAdminSalesTrend } from '../../../api/sales';
import { BarChart, Card } from '../../../components/ui';
import { compactNumber, formatCompactMoney } from '../../../data/formatters';
import { bucketPoints, integer } from '../../../features/reporting/salesFormat';
import { vndDisplay } from '../../../features/reporting/useDisplayMoney';
import { ResourceView } from '../ResourceView';
import { useAdminResource } from '../../../features/workspace/useAdminResource';
import type { DashboardPeriod } from '../../../features/workspace/dashboardPeriod';
import type { useDashboardData } from './useDashboardData';

const MIN_HEIGHT = 204;

/**
 * Plot height that uses the room a large desktop screen leaves under the one-screen layout: the fixed rows
 * take about 720px, the chart grows with the rest. Narrow windows stack and scroll, so they keep the minimum.
 */
function useChartHeight() {
  const measure = () =>
    typeof window !== 'undefined' && window.innerWidth >= 1280
      ? Math.min(480, Math.max(MIN_HEIGHT, window.innerHeight - 720))
      : MIN_HEIGHT;
  const [height, setHeight] = useState(measure);
  useEffect(() => {
    const update = () => setHeight(measure());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return height;
}

/** Tickets (bars) and net sales (line, right axis) over the period. */
export function AdminSalesChart({
  period,
  range,
}: {
  period: DashboardPeriod;
  range: ReturnType<typeof useDashboardData>['range'];
}) {
  const { t } = useTranslation('admin-events');
  const height = useChartHeight();
  const [resource, retry] = useAdminResource(
    (signal) => getAdminSalesTrend(range, period === 'today' ? 'hour' : 'day', signal),
    period + range.from + range.to + ':trend',
    60_000,
  );
  return (
    <Card
      title={t('admin-events:dash_trend_title')}
      action={
        <ul className="tb-chart-legend adm-dash-legend">
          <li>
            <span className="tb-chart-swatch" data-tone="chart-3" data-shape="bar" />
            {t('admin-events:dash_kpi_tickets')}
          </li>
          <li>
            <span className="tb-chart-swatch" data-tone="chart-5" data-shape="line" />
            {t('admin-events:dashboard_netSales')}
          </li>
        </ul>
      }
    >
      <ResourceView resource={resource} retry={retry}>
        {(data) => {
          if (data.buckets.length === 0)
            return <p className="adm-muted">{t('admin-events:dashboard_trendEmpty')}</p>;
          const points = bucketPoints(data.buckets, data.groupBy);
          return (
            <BarChart
              label={t('admin-events:dash_trend_title')}
              categories={points.map((point) => point.label)}
              axisLabels={points.map((point) => point.axis)}
              series={[
                {
                  key: 'tickets',
                  label: t('admin-events:dash_kpi_tickets'),
                  tone: 'chart-3',
                  values: points.map((point) => point.tickets ?? 0),
                  format: (value) => integer.format(value),
                },
                {
                  key: 'sales',
                  label: t('admin-events:dashboard_netSales'),
                  tone: 'chart-5',
                  type: 'line',
                  axis: 'secondary',
                  values: points.map((point) => vndDisplay.convert(point.revenue ?? 0)),
                  format: vndDisplay.formatConverted,
                },
              ]}
              formatAxis={(value) => compactNumber.format(value)}
              formatSecondaryAxis={(value) => formatCompactMoney(value, vndDisplay.currency)}
              height={height}
              legend={false}
            />
          );
        }}
      </ResourceView>
    </Card>
  );
}
