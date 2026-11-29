import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getSellThrough } from '../../../api/management/insights';
import { getOperationsReport, type OperationsPerformanceRow } from '../../../api/operations';
import { AdminSection } from '../../../components/admin/AdminSection';
import { DataTable } from '../../../components/admin/DataTable';
import { LifecycleBadge, SalesBadge } from '../../../components/admin/StatusBadge';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { formatPercent, integer } from '../../../features/reporting/salesFormat';
import { AdminResourceState } from '../AdminResourceState';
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
    <AdminSection
      title={t('admin-events:dashboard_sellThrough')}
      description={t('admin-events:dashboard_sellThroughHint')}
      actions={
        <Link className="admin-secondary-action ops-compact" to="/admin/performance-operations">
          {t('admin-events:dashboard_openOperations')}
        </Link>
      }
    >
      <AdminResourceState resource={resource} retry={retry}>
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
                cell: ({ performance }) => formatAdminDateTime(performance.startsAt),
              },
              {
                key: 'status',
                header: t('admin-events:col_status'),
                cell: ({ performance }) => (
                  <span className="admin-badge-row">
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
                    <SoldBar sold={sold} capacity={capacity} />
                  ),
              },
              {
                key: 'velocity',
                header: t('admin-events:dashboard_perDay'),
                align: 'end',
                cell: ({ perDay: value }) => (value === undefined ? '—' : perDay.format(value)),
              },
            ]}
          />
        )}
      </AdminResourceState>
    </AdminSection>
  );
}

export function SoldBar({ sold, capacity }: { sold: number; capacity: number }) {
  const { t } = useTranslation('admin-events');
  const share = capacity > 0 ? Math.min(100, (sold / capacity) * 100) : 0;
  return (
    <span className="admin-sold">
      <span className="admin-sold-text">
        {t('admin-events:sold_of', {
          sold: integer.format(sold),
          capacity: integer.format(capacity),
        })}
        <span className="adm-muted"> · {formatPercent(share)}</span>
      </span>
      <span
        className="admin-sold-bar"
        role="progressbar"
        aria-label={t('admin-events:sold_bar')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share)}
      >
        <span style={{ inlineSize: `${share}%` }} />
      </span>
    </span>
  );
}
