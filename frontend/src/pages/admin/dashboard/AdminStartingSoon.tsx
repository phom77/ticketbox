import { useTranslation } from 'react-i18next';
import { getSellThrough } from '../../../api/management/insights';
import { getOperationsReport, type OperationsPerformanceRow } from '../../../api/operations';
import { ButtonLink, Card, List, ListItem } from '../../../components/ui';
import { dateFormatter } from '../../../data/formatters';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { formatPercent } from '../../../features/reporting/salesFormat';
import { ResourceView } from '../ResourceView';
import { useAdminResource } from '../../../features/workspace/useAdminResource';

const startFormat = dateFormatter({
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const HOUR = 60 * 60 * 1000;
const SOON_ROWS = 3;

type SoonRow = { performance: OperationsPerformanceRow; sold?: number; capacity?: number };

async function loadSoon(signal: AbortSignal): Promise<SoonRow[]> {
  const now = new Date();
  const asOf = now.toISOString();
  const page = await getOperationsReport(
    'admin',
    {
      status: 'UPCOMING',
      asOf,
      from: asOf,
      to: new Date(now.getTime() + 24 * HOUR).toISOString(),
      size: SOON_ROWS,
    },
    signal,
  );
  const rows = [...page.content].sort(
    (a, b) => Date.parse(a.startsAt ?? '') - Date.parse(b.startsAt ?? ''),
  );
  const stock = new Map(
    rows.length
      ? (
          await getSellThrough(
            rows.map((row) => row.id),
            signal,
          ).catch(() => [])
        ).map((row) => [row.performanceId, row])
      : [],
  );
  return rows.map((performance) => ({
    performance,
    sold: stock.get(performance.id)?.sold,
    capacity: stock.get(performance.id)?.capacity,
  }));
}

/** Performances that start within 24 hours, with how full they are. */
export function AdminStartingSoon() {
  const { t } = useTranslation('admin-events');
  const [resource, retry] = useAdminResource(loadSoon, 'starting-soon', 60_000);
  return (
    <Card
      className="adm-dash-soon"
      title={t('admin-events:soon_title')}
      action={
        <ButtonLink size="sm" to="/admin/performance-operations">
          {t('admin-events:dash_soon_open')}
        </ButtonLink>
      }
    >
      <ResourceView resource={resource} retry={retry}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="adm-muted">{t('admin-events:soon_empty')}</p>
          ) : (
            <List label={t('admin-events:soon_title')}>
              {rows.map(({ performance, sold, capacity }) => (
                <ListItem
                  key={performance.id}
                  title={<span title={performance.title}>{performance.title}</span>}
                  meta={
                    <span title={formatAdminDateTime(performance.startsAt)}>
                      {performance.startsAt
                        ? startFormat.format(new Date(performance.startsAt))
                        : '—'}
                    </span>
                  }
                  trailing={
                    sold !== undefined && capacity ? (
                      <span title={t('admin-events:soon_sold', { sold, capacity })}>
                        {formatPercent((sold / capacity) * 100)}
                      </span>
                    ) : null
                  }
                  to={`/admin/events/${encodeURIComponent(performance.eventId)}?show=${performance.id}`}
                />
              ))}
            </List>
          )
        }
      </ResourceView>
    </Card>
  );
}
