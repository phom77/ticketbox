import { useTranslation } from 'react-i18next';
import type { SalesTrend } from '../../../api/sales';
import { BarChart, Card } from '../../../components/ui';
import { formatCompactMoney } from '../../../data/formatters';
import { bucketPoints, integer } from '../../../features/reporting/salesFormat';
import { vndDisplay as vnd } from '../../../features/reporting/useDisplayMoney';

/**
 * Money or ticket volume per bucket: the two flows as bars (sold and refunded) and the net as a line, so a
 * refund spike is visible next to the sales it offsets. The tooltip lists all three figures for the bucket.
 */
export function SalesTrendCard({
  trend,
  kind,
}: {
  trend: SalesTrend;
  kind: 'revenue' | 'tickets';
}) {
  const { t } = useTranslation();
  const points = bucketPoints(trend.buckets, trend.groupBy);
  const revenue = kind === 'revenue';
  const title = t(
    revenue ? 'operations-reports:salesRevenueTrend' : 'operations-reports:salesTicketTrend',
  );
  const pick = (
    money: (bucket: SalesTrend['buckets'][number]) => number | undefined,
    count: (bucket: SalesTrend['buckets'][number]) => number,
  ) => trend.buckets.map((bucket) => (revenue ? vnd.convert(money(bucket) ?? 0) : count(bucket)));
  return (
    <Card title={title}>
      {trend.buckets.length === 0 ? (
        <p className="admin-reports-note">{t('operations-reports:salesEmpty')}</p>
      ) : (
        <BarChart
          label={title}
          categories={points.map((point) => point.label)}
          axisLabels={points.map((point) => point.axis)}
          series={[
            {
              key: 'sold',
              label: t(
                revenue
                  ? 'operations-reports:salesSeriesGross'
                  : 'operations-reports:salesSeriesSold',
              ),
              tone: 'chart-1',
              values: pick(
                (bucket) => bucket.grossSales,
                (bucket) => bucket.ticketsSold,
              ),
            },
            {
              key: 'refunded',
              label: t(
                revenue
                  ? 'operations-reports:salesRefunds'
                  : 'operations-reports:salesSeriesRefunded',
              ),
              tone: 'chart-3',
              values: pick(
                (bucket) => bucket.refunds,
                (bucket) => bucket.ticketsRefunded,
              ),
            },
            {
              key: 'net',
              label: t(
                revenue ? 'operations-reports:salesNet' : 'operations-reports:salesNetTickets',
              ),
              tone: 'chart-2',
              type: 'line',
              values: pick(
                (bucket) => bucket.netSales,
                (bucket) => bucket.netTickets,
              ),
            },
          ]}
          formatValue={revenue ? vnd.formatConverted : integer.format}
          formatAxis={revenue ? (value) => formatCompactMoney(value, vnd.currency) : undefined}
          height={280}
        />
      )}
    </Card>
  );
}
