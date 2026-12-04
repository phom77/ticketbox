import { useTranslation } from 'react-i18next';
import { getSellThrough } from '../../../api/management/insights';
import { getOperationsReport, type OperationsPerformanceRow } from '../../../api/operations';
import { Card, ButtonLink, DataTable, LifecycleBadge, SalesBadge } from '../../../components/ui';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { ResourceView } from '../ResourceView';
import { SoldMeter } from '../SoldMeter';
import { useAdminResource } from '../useAdminResource';

const DAY = 24 * 60 * 60 * 1000;
const ROWS = 10;

type Row = {
  performance: OperationsPerformanceRow;
  capacity?: number;
  sold?: number;
  perDay?: number;
};

async function load(signal: AbortSignal): Promise<Row[]> {
  const now = new Date();
  const asOf = now.toISOString();
  const [onSale, upcoming] = await Promise.all([
    getOperationsReport('admin', { status: 'ON_SALE_NOW', asOf, size: 100 }, signal),
    getOperationsReport(
      'admin',
      {
        status: 'UPCOMING',
        asOf,
        from: asOf,
        to: new Date(now.getTime() + 7 * DAY).toISOString(),
        size: 100,
      },
      signal,
    ),
  ]);
  const unique = new Map<string, OperationsPerformanceRow>();
  for (const row of [...onSale.content, ...upcoming.content]) unique.set(row.id, row);
  const performances = [...unique.values()]
    .sort((a, b) => Date.parse(a.startsAt ?? '') - Date.parse(b.startsAt ?? ''))
    .slice(0, 100);
  const stock = new Map(
    performances.length
      ? (
          await getSellThrough(
            performances.map((row) => row.id),
            signal,
          ).catch(() => [])
        ).map((row) => [row.performanceId, row])
      : [],
  );
  return performances.map((performance) => {
    const figures = stock.get(performance.id);
    return {
      performance,
      capacity: figures?.capacity,
      sold: figures?.sold,
      perDay: figures ? figures.soldLast7Days / 7 : undefined,
    };
  });
}

/** On-sale and next-seven-days performances with how full they are and how fast they sell. */
export function AdminSellThrough() {
  const { t } = useTranslation('admin-events');
  const [resource, retry] = useAdminResource(load, 'sell-through', 60_000);
  const perDay = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
  return (
    <Card
      title={t('admin-events:dashboard_sellThrough')}
      description={t('admin-events:dashboard_sellThroughHint')}
      padding="none"
      action={
        <ButtonLink size="sm" to="/admin/performance-operations">
          {t('admin-events:dashboard_openOperations')}
        </ButtonLink>
      }
    >
      <ResourceView resource={resource} retry={retry}>
        {(rows) => (
          <DataTable
            caption={t('admin-events:dashboard_sellThrough')}
            rows={rows.slice(0, ROWS)}
            rowKey={(row) => row.performance.id}
            getRowHref={(row) =>
              `/admin/events/${encodeURIComponent(row.performance.eventId)}?show=${row.performance.id}`
            }
            empty={<p>{t('admin-events:dashboard_sellThroughEmpty')}</p>}
            columns={[
              {
                key: 'event',
                header: t('admin-events:col_event'),
                cell: ({ performance }) => performance.title,
              },
              {
                key: 'start',
                header: t('admin-events:col_start'),
                mono: true,
                cell: ({ performance }) => formatAdminDateTime(performance.startsAt),
              },
              {
                key: 'status',
                header: t('admin-events:col_status'),
                cell: ({ performance }) => (
                  <span className="adm-badges">
                    <LifecycleBadge status={performance.lifecycle} />
                    <SalesBadge status={performance.sales} />
                  </span>
                ),
              },
              {
                key: 'sold',
                header: t('admin-events:col_sold'),
                cell: ({ capacity, sold }) =>
                  capacity === undefined || sold === undefined ? (
                    '—'
                  ) : (
                    <SoldMeter sold={sold} capacity={capacity} />
                  ),
              },
              {
                key: 'velocity',
                header: t('admin-events:dashboard_perDay'),
                numeric: true,
                cell: ({ perDay: value }) => (value === undefined ? '—' : perDay.format(value)),
              },
            ]}
          />
        )}
      </ResourceView>
    </Card>
  );
}
