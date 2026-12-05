import { useTranslation } from 'react-i18next';
import type { PaymentHealth, ProviderHealth } from '../../../api/management/insights';
import { Card, StackedBar } from '../../../components/ui';
import { formatPercent, integer } from '../../../features/reporting/salesFormat';
import { ResourceView } from '../ResourceView';
import type { Slot } from './useDashboardData';

const known = ['MOCK', 'MOMO', 'VNPAY'];

/** Success rate per payment provider for the chosen period, with the outcome mix as one bar. */
export function AdminPaymentHealth({ slot }: { slot: Slot<PaymentHealth> }) {
  const { t } = useTranslation('admin-events');
  const providerName = (provider: string) =>
    known.includes(provider) ? t(`provider_${provider}`) : provider;
  const rate = (row: ProviderHealth) =>
    row.initiated.count > 0
      ? formatPercent((row.succeeded.count / row.initiated.count) * 100)
      : '—';
  return (
    <Card title={t('admin-events:dashboard_paymentHealth')}>
      <ResourceView resource={slot.resource} retry={slot.retry}>
        {(data) =>
          data.providers.length === 0 ? (
            <p className="adm-muted">{t('admin-events:dashboard_paymentEmpty')}</p>
          ) : (
            <>
              <ul className="adm-pay" aria-label={t('admin-events:dashboard_paymentHealth')}>
                {data.providers.map((row) => {
                  const name = providerName(row.provider);
                  const parts = [
                    { key: 'succeeded', tone: 'success', count: row.succeeded.count },
                    { key: 'failed', tone: 'danger', count: row.failed.count },
                    { key: 'unknown', tone: 'warning', count: row.unknown.count },
                    { key: 'abandoned', tone: 'neutral', count: row.abandoned.count },
                  ] as const;
                  return (
                    <li key={row.provider}>
                      <div className="adm-pay-head">
                        <span>{name}</span>
                        <small>
                          {t('admin-events:dash_paymentCount', {
                            succeeded: integer.format(row.succeeded.count),
                            initiated: integer.format(row.initiated.count),
                          })}
                        </small>
                        <strong>{rate(row)}</strong>
                      </div>
                      <StackedBar
                        segments={parts.map((part) => ({
                          key: part.key,
                          tone: part.tone,
                          value: part.count,
                          label: `${t(`payment_${part.key}`)}: ${part.count}`,
                        }))}
                        summary={`${name}: ${parts
                          .map((part) => `${t(`payment_${part.key}`)} ${part.count}`)
                          .join(', ')}`}
                      />
                    </li>
                  );
                })}
              </ul>
              <dl className="adm-pay-totals">
                {(['succeeded', 'failed', 'unknown', 'abandoned'] as const).map((key) => (
                  <div key={key}>
                    <dt>
                      <i data-tone={key} aria-hidden="true" />
                      {t(`payment_${key}`)}
                    </dt>
                    <dd>
                      {integer.format(data.providers.reduce((sum, row) => sum + row[key].count, 0))}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )
        }
      </ResourceView>
    </Card>
  );
}
