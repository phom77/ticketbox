import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { getSalesTrend } from '../../../api/sales';
import { BarChart, Card } from '../../../components/ui';
import { compactNumber, formatCompactMoney } from '../../../data/formatters';
import { bucketPoints, integer } from '../../../features/reporting/salesFormat';
import type { DisplayMoney } from '../../../features/reporting/useDisplayMoney';
import type { DashboardPeriod } from '../../../features/workspace/dashboardPeriod';
import { SectionView } from './SectionView';
import { useSection } from './useSection';

/** Tickets sold (bars) and, with FINANCE, net sales (line on the right axis) over the selected period. */
export function OrganizerSalesTrend({
  period,
  range,
  finance,
  display,
}: {
  period: DashboardPeriod;
  range: { from: string; to: string };
  finance: boolean;
  display: DisplayMoney;
}) {
  const { t } = useTranslation('operations-dashboard');
  const load = useCallback(
    (signal: AbortSignal) => getSalesTrend(range, period === 'today' ? 'hour' : 'day', signal),
    [range, period],
  );
  const [result, retry] = useSection(load);
  return (
    <Card
      title={t('operations-dashboard:trendTitle')}
      action={
        <ul className="tb-chart-legend">
          <li>
            <span className="tb-chart-swatch" data-tone="chart-3" data-shape="bar" />
            {t('operations-dashboard:kpi_netTickets')}
          </li>
          {finance && (
            <li>
              <span className="tb-chart-swatch" data-tone="chart-5" data-shape="line" />
              {t('operations-dashboard:kpi_netSales')}
            </li>
          )}
        </ul>
      }
    >
      <SectionView result={result} retry={retry}>
        {(data) => {
          if (data.buckets.length === 0)
            return <p className="org-dash-muted">{t('operations-dashboard:trendEmpty')}</p>;
          const points = bucketPoints(data.buckets, data.groupBy);
          return (
            <BarChart
              label={t('operations-dashboard:trendTitle')}
              categories={points.map((point) => point.label)}
              axisLabels={points.map((point) => point.axis)}
              series={[
                {
                  key: 'tickets',
                  label: t('operations-dashboard:kpi_netTickets'),
                  tone: 'chart-3',
                  values: points.map((point) => point.tickets ?? 0),
                  format: (value) => integer.format(value),
                },
                ...(finance
                  ? [
                      {
                        key: 'sales',
                        label: t('operations-dashboard:kpi_netSales'),
                        tone: 'chart-5' as const,
                        type: 'line' as const,
                        axis: 'secondary' as const,
                        values: points.map((point) => display.convert(point.revenue ?? 0)),
                        format: display.formatConverted,
                      },
                    ]
                  : []),
              ]}
              formatAxis={(value) => compactNumber.format(value)}
              formatSecondaryAxis={(value) => formatCompactMoney(value, display.currency)}
              height={260}
              legend={false}
            />
          );
        }}
      </SectionView>
    </Card>
  );
}
