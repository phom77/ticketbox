import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { getPaymentHealth, type ProviderHealth } from '../../../api/management/insights';
import { Card, StackedBar } from '../../../components/ui';
import { formatPercent, integer } from '../../../features/reporting/salesFormat';
import { presetRange } from '../../../features/reporting/salesPeriod';
import { ResourceView } from '../ResourceView';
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
    <Card
      title={t('admin-events:dashboard_paymentHealth')}
      description={t('admin-events:dashboard_paymentHint')}
    >
      <ResourceView resource={resource} retry={retry}>
        {(data) =>
          data.providers.length === 0 ? (
            <p className="adm-muted">{t('admin-events:dashboard_paymentEmpty')}</p>
          ) : (
            <ul className="adm-providers" aria-label={t('admin-events:dashboard_paymentHealth')}>
              {data.providers.map((row) => {
                const parts = [
                  { key: 'succeeded', tone: 'success', count: row.succeeded.count },
                  { key: 'failed', tone: 'danger', count: row.failed.count },
                  { key: 'unknown', tone: 'warning', count: row.unknown.count },
                  { key: 'abandoned', tone: 'neutral', count: row.abandoned.count },
                ] as const;
                const name = providerName(row.provider);
                return (
                  <Card
                    key={row.provider}
                    as="li"
                    inset
                    headingLevel={3}
                    title={name}
                    action={
                      <span className="adm-rate">
                        {t('admin-events:payment_rate')}: <strong>{rate(row)}</strong>
                      </span>
                    }
                  >
                    <StackedBar
                      summary={`${name}: ${parts
                        .map((part) => `${t(`payment_${part.key}`)} ${integer.format(part.count)}`)
                        .join(', ')}`}
                      segments={parts.map((part) => ({
                        key: part.key,
                        tone: part.tone,
                        value: part.count,
                        label: t(`payment_${part.key}`),
                      }))}
                    />
                    <dl className="adm-legend">
                      {parts.map((part) => (
                        <div key={part.key}>
                          <dt>
                            <span className="adm-swatch" data-tone={part.tone} aria-hidden="true" />
                            {t(`payment_${part.key}`)}
                          </dt>
                          <dd>{integer.format(part.count)}</dd>
                        </div>
                      ))}
                    </dl>
                  </Card>
                );
              })}
            </ul>
          )
        }
      </ResourceView>
    </Card>
  );
}
