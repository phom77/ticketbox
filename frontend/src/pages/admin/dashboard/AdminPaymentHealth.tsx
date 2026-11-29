import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getPaymentHealth, type ProviderHealth } from '../../../api/management/insights';
import { AdminSection } from '../../../components/admin/AdminSection';
import { DataTable } from '../../../components/admin/DataTable';
import { formatPercent, integer } from '../../../features/reporting/salesFormat';
import { presetRange } from '../../../features/reporting/salesPeriod';
import { AdminResourceState } from '../AdminResourceState';
import { useAdminResource } from '../useAdminResource';
import type { DashboardPeriod } from './dashboardPeriod';

const known = ['MOCK', 'MOMO', 'VNPAY'];

/** Outcome of payments by provider for the chosen period. */
export function AdminPaymentHealth({ period }: { period: DashboardPeriod }) {
  const { t } = useTranslation('admin-events');
  const range = useMemo(() => presetRange(period), [period]);
  const [resource, retry] = useAdminResource(
    (signal) => getPaymentHealth(range.from, range.to, signal),
    period + range.from + range.to,
    60_000,
  );
  const providerName = (provider: string) =>
    known.includes(provider) ? t(`provider_${provider}`) : provider;
  const rate = (row: ProviderHealth) =>
    row.initiated.count > 0
      ? formatPercent((row.succeeded.count / row.initiated.count) * 100)
      : '—';
  return (
    <AdminSection
      title={t('admin-events:dashboard_paymentHealth')}
      description={t('admin-events:dashboard_paymentHint')}
    >
      <AdminResourceState resource={resource} retry={retry}>
        {(data) => (
          <DataTable
            caption={t('admin-events:dashboard_paymentHealth')}
            rows={data.providers}
            rowKey={(row) => row.provider}
            empty={<p>{t('admin-events:dashboard_paymentEmpty')}</p>}
            columns={[
              {
                key: 'provider',
                header: t('admin-events:col_provider'),
                cell: (row) => providerName(row.provider),
              },
              {
                key: 'succeeded',
                header: t('admin-events:payment_succeeded'),
                align: 'end',
                cell: (row) => integer.format(row.succeeded.count),
              },
              {
                key: 'failed',
                header: t('admin-events:payment_failed'),
                align: 'end',
                cell: (row) => integer.format(row.failed.count),
              },
              {
                key: 'unknown',
                header: t('admin-events:payment_unknown'),
                align: 'end',
                cell: (row) => integer.format(row.unknown.count),
              },
              {
                key: 'abandoned',
                header: t('admin-events:payment_abandoned'),
                align: 'end',
                cell: (row) => integer.format(row.abandoned.count),
              },
              {
                key: 'rate',
                header: t('admin-events:payment_rate'),
                align: 'end',
                cell: rate,
              },
            ]}
          />
        )}
      </AdminResourceState>
    </AdminSection>
  );
}
