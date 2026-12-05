import { useTranslation } from 'react-i18next';
import { getOrganizationStats, getSellThrough } from '../../../api/management/insights';
import { getOperationsReport, type OperationsPerformanceRow } from '../../../api/operations';
import {
  ButtonLink,
  Card,
  List,
  ListItem,
  SalesBadge,
  StatTile,
  Thumbnail,
} from '../../../components/ui';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { integer } from '../../../features/reporting/salesFormat';
import { ResourceView } from '../ResourceView';
import { SoldMeter } from '../SoldMeter';
import { useAdminResource } from '../useAdminResource';

const HOUR = 60 * 60 * 1000;
const SOON_ROWS = 6;

type Pulse = {
  onSale: number;
  next24h: number;
  next7d: number;
  paused: number;
  soldOut: number;
  organizersSelling: number | null;
};

type SoonRow = { performance: OperationsPerformanceRow; sold?: number; capacity?: number };

async function loadPulse(signal: AbortSignal): Promise<Pulse> {
  const now = new Date();
  const asOf = now.toISOString();
  const within = (hours: number) => new Date(now.getTime() + hours * HOUR).toISOString();
  const [onSale, next24h, next7d, soldOut, organizations] = await Promise.all([
    getOperationsReport('admin', { status: 'ON_SALE_NOW', asOf, size: 100 }, signal),
    getOperationsReport(
      'admin',
      { status: 'UPCOMING', asOf, from: asOf, to: within(24), size: 1 },
      signal,
    ),
    getOperationsReport(
      'admin',
      { status: 'UPCOMING', asOf, from: asOf, to: within(24 * 7), size: 100 },
      signal,
    ),
    getOperationsReport('admin', { status: 'SOLD_OUT', asOf, from: asOf, size: 1 }, signal),
    getOrganizationStats(signal).catch(() => null),
  ]);
  const performances = new Map<string, OperationsPerformanceRow>();
  for (const row of [...onSale.content, ...next7d.content]) performances.set(row.id, row);
  return {
    onSale: onSale.totalElements,
    next24h: next24h.totalElements,
    next7d: next7d.totalElements,
    paused: [...performances.values()].filter((row) => row.salesSuspended).length,
    soldOut: soldOut.totalElements,
    organizersSelling: organizations
      ? organizations.filter((row) => row.liveEvents > 0).length
      : null,
  };
}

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

/** What is happening on the platform right now, independent of the sales period. */
export function AdminPlatformPulse() {
  const { t } = useTranslation('admin-events');
  const [resource, retry] = useAdminResource(loadPulse, 'platform-pulse', 60_000);
  return (
    <Card title={t('admin-events:pulse_title')} description={t('admin-events:pulse_hint')}>
      <ResourceView resource={resource} retry={retry}>
        {(pulse) => (
          <div className="adm-stats-frame">
            <div className="adm-stats">
              <StatTile
                label={t('admin-events:pulse_onSale')}
                value={integer.format(pulse.onSale)}
                meta={t('admin-events:pulse_onSaleMeta')}
              />
              <StatTile
                label={t('admin-events:pulse_next24h')}
                value={integer.format(pulse.next24h)}
                meta={t('admin-events:pulse_next24hMeta')}
              />
              <StatTile
                label={t('admin-events:pulse_next7d')}
                value={integer.format(pulse.next7d)}
                meta={t('admin-events:pulse_next7dMeta')}
              />
              <StatTile
                label={t('admin-events:pulse_paused')}
                value={integer.format(pulse.paused)}
                tone={pulse.paused > 0 ? 'warning' : undefined}
                meta={t('admin-events:pulse_pausedMeta')}
              />
              <StatTile
                label={t('admin-events:pulse_soldOut')}
                value={integer.format(pulse.soldOut)}
                meta={t('admin-events:pulse_soldOutMeta')}
              />
              <StatTile
                label={t('admin-events:pulse_organizers')}
                value={
                  pulse.organizersSelling === null ? '—' : integer.format(pulse.organizersSelling)
                }
                meta={t('admin-events:pulse_organizersMeta')}
              />
            </div>
          </div>
        )}
      </ResourceView>
    </Card>
  );
}

/** Performances that start within 24 hours, with how full they are. */
export function AdminStartingSoon() {
  const { t } = useTranslation('admin-events');
  const [resource, retry] = useAdminResource(loadSoon, 'starting-soon', 60_000);
  return (
    <Card
      title={t('admin-events:soon_title')}
      description={t('admin-events:soon_hint')}
      action={
        <ButtonLink size="sm" to="/admin/performance-operations">
          {t('admin-events:dashboard_openOperations')}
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
                  media={<Thumbnail alt="" fallback={performance.title} size="sm" />}
                  title={performance.title}
                  meta={
                    <span className="adm-soon-meta">
                      <span>
                        {formatAdminDateTime(performance.startsAt)}
                        {performance.venueName ? ` · ${performance.venueName}` : ''}
                      </span>
                      {sold !== undefined && capacity !== undefined ? (
                        <SoldMeter sold={sold} capacity={capacity} />
                      ) : null}
                    </span>
                  }
                  trailing={<SalesBadge status={performance.sales} />}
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
