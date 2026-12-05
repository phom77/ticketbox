import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getPaymentHealth } from '../../../api/management/insights';
import {
  getAdminSalesBreakdown,
  getAdminSalesSummary,
  type SalesBreakdownRow,
} from '../../../api/sales';
import { Card, List, ListItem, MeterBar, StatTile, Thumbnail } from '../../../components/ui';
import { paymentProviderLabel } from '../../../features/format/adminLabels';
import { formatPercent, integer } from '../../../features/reporting/salesFormat';
import { presetRange } from '../../../features/reporting/salesPeriod';
import { vndDisplay } from '../../../features/reporting/useDisplayMoney';
import { ResourceView } from '../ResourceView';
import { useAdminResource } from '../useAdminResource';
import { useOrganizationNames } from '../useOrganizationNames';
import type { DashboardPeriod } from './dashboardPeriod';

const REFRESH_MS = 60_000;
const ROWS = 5;

const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : null);
const percentOrDash = (value: number | null) => (value === null ? '—' : formatPercent(value));

/** Order value, refunds and checkout conversion for the period: the figures behind the headline KPIs. */
export function AdminConversion({ period }: { period: DashboardPeriod }) {
  const { t } = useTranslation('admin-events');
  const range = useMemo(() => presetRange(period), [period]);
  const key = period + range.from + range.to;
  const [resource, retry] = useAdminResource(
    async (signal) => {
      const [summary, health] = await Promise.all([
        getAdminSalesSummary(range, signal),
        getPaymentHealth(range.from, range.to, signal),
      ]);
      const total = (pick: 'initiated' | 'succeeded' | 'unknown' | 'abandoned') =>
        health.providers.reduce((sum, row) => sum + row[pick].count, 0);
      return {
        gross: summary.grossSales ?? 0,
        averageOrder: summary.orders > 0 ? (summary.grossSales ?? 0) / summary.orders : null,
        refundRate: share(summary.ticketsRefunded, summary.ticketsSold),
        ticketsRefunded: summary.ticketsRefunded,
        initiated: total('initiated'),
        succeeded: total('succeeded'),
        unknown: total('unknown'),
        abandoned: total('abandoned'),
      };
    },
    key + ':conversion',
    REFRESH_MS,
  );
  return (
    <Card
      title={t('admin-events:conversion_title')}
      description={t('admin-events:conversion_hint')}
    >
      <ResourceView resource={resource} retry={retry}>
        {(data) => {
          const success = share(data.succeeded, data.initiated);
          return (
            <div className="adm-stats-frame">
              <div className="adm-stats">
                <StatTile
                  label={t('admin-events:conversion_gross')}
                  value={vndDisplay.format(data.gross)}
                  meta={t('admin-events:conversion_grossMeta')}
                />
                <StatTile
                  label={t('admin-events:conversion_averageOrder')}
                  value={data.averageOrder === null ? '—' : vndDisplay.format(data.averageOrder)}
                  meta={t('admin-events:conversion_averageOrderMeta')}
                />
                <StatTile
                  label={t('admin-events:conversion_refundRate')}
                  value={percentOrDash(data.refundRate)}
                  meta={t('admin-events:conversion_refundRateMeta', {
                    count: data.ticketsRefunded,
                    value: integer.format(data.ticketsRefunded),
                  })}
                />
                <StatTile
                  label={t('admin-events:conversion_paymentSuccess')}
                  value={percentOrDash(success)}
                  tone={success !== null && success < 85 ? 'warning' : undefined}
                  meta={t('admin-events:conversion_paymentSuccessMeta', {
                    succeeded: integer.format(data.succeeded),
                    initiated: integer.format(data.initiated),
                  })}
                />
                <StatTile
                  label={t('admin-events:conversion_abandoned')}
                  value={integer.format(data.abandoned)}
                  meta={t('admin-events:conversion_abandonedMeta')}
                />
                <StatTile
                  label={t('admin-events:conversion_unknown')}
                  value={integer.format(data.unknown)}
                  tone={data.unknown > 0 ? 'warning' : undefined}
                  meta={t('admin-events:conversion_unknownMeta')}
                />
              </div>
            </div>
          );
        }}
      </ResourceView>
    </Card>
  );
}

function MixList({
  label,
  rows,
  name,
  to,
}: {
  label: string;
  rows: SalesBreakdownRow[];
  name: (row: SalesBreakdownRow) => string;
  to?: (row: SalesBreakdownRow) => string | undefined;
}) {
  const { t } = useTranslation('admin-events');
  const total = rows.reduce((sum, row) => sum + Math.max(0, row.netSales ?? 0), 0);
  return (
    <List label={label}>
      {rows.map((row) => {
        const value = Math.max(0, row.netSales ?? 0);
        const percent = share(value, total);
        return (
          <ListItem
            key={row.key ?? row.label ?? name(row)}
            media={<Thumbnail alt="" fallback={name(row)} size="sm" />}
            title={name(row)}
            meta={
              <span className="adm-mix-meta">
                <MeterBar
                  value={value}
                  max={total}
                  label={name(row)}
                  valueText={t('admin-events:mix_share', { value: percentOrDash(percent) })}
                />
                <span>
                  {t('admin-events:mix_shareTickets', {
                    share: percentOrDash(percent),
                    count: row.netTickets,
                    value: integer.format(row.netTickets),
                  })}
                </span>
              </span>
            }
            trailing={vndDisplay.format(row.netSales ?? 0)}
            to={to?.(row)}
          />
        );
      })}
    </List>
  );
}

/** Who and what the period's sales came from: top organizers and payment methods by net sales. */
export function AdminSalesMix({ period }: { period: DashboardPeriod }) {
  const { t } = useTranslation('admin-events');
  const range = useMemo(() => presetRange(period), [period]);
  const key = period + range.from + range.to;
  const [organizations, retryOrganizations] = useAdminResource(
    (signal) => getAdminSalesBreakdown(range, 'organization', signal),
    key + ':organizations',
    REFRESH_MS,
  );
  const [providers, retryProviders] = useAdminResource(
    (signal) => getAdminSalesBreakdown(range, 'provider', signal),
    key + ':providers',
    REFRESH_MS,
  );
  const top = (rows: SalesBreakdownRow[]) =>
    rows
      .filter((row) => (row.netSales ?? 0) > 0 || row.netTickets > 0)
      .sort((a, b) => (b.netSales ?? 0) - (a.netSales ?? 0))
      .slice(0, ROWS);
  const names = useOrganizationNames();
  const providerName = (row: SalesBreakdownRow) =>
    row.label === 'UNKNOWN'
      ? t('admin-events:mix_providerUnknown')
      : paymentProviderLabel(row.label ?? row.key);
  return (
    <>
      <Card
        title={t('admin-events:mix_organizers')}
        description={t('admin-events:mix_organizersHint')}
      >
        <ResourceView resource={organizations} retry={retryOrganizations}>
          {(data) => {
            const rows = top(data.rows);
            return rows.length === 0 ? (
              <p className="adm-muted">{t('admin-events:mix_empty')}</p>
            ) : (
              <MixList
                label={t('admin-events:mix_organizers')}
                rows={rows}
                name={(row) =>
                  (row.key ? names.get(row.key) : undefined) ??
                  row.label ??
                  t('admin-events:mix_unattributed')
                }
                to={(row) =>
                  row.key ? `/admin/organizations/${encodeURIComponent(row.key)}` : undefined
                }
              />
            );
          }}
        </ResourceView>
      </Card>
      <Card
        title={t('admin-events:mix_providers')}
        description={t('admin-events:mix_providersHint')}
      >
        <ResourceView resource={providers} retry={retryProviders}>
          {(data) => {
            const rows = top(data.rows);
            return rows.length === 0 ? (
              <p className="adm-muted">{t('admin-events:mix_empty')}</p>
            ) : (
              <MixList label={t('admin-events:mix_providers')} rows={rows} name={providerName} />
            );
          }}
        </ResourceView>
      </Card>
    </>
  );
}
