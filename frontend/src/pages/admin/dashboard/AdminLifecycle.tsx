import { useTranslation } from 'react-i18next';
import type { CatalogInsights, CatalogLifecycle } from '../../../api/management/insights';
import { Card } from '../../../components/ui';
import { integer } from '../../../features/reporting/salesFormat';
import { ResourceView } from '../ResourceView';
import type { Slot } from './useDashboardData';

const order: CatalogLifecycle[] = [
  'ON_SALE',
  'SCHEDULED',
  'SOLD_OUT',
  'IN_REVIEW',
  'CHANGES_REQUESTED',
  'DRAFT',
  'PAST',
  'CANCELLED',
];

/** Every event once, by where it is in its life: a count and a bar relative to the largest status. */
export function AdminLifecycle({ slot }: { slot: Slot<CatalogInsights> }) {
  const { t } = useTranslation('admin-events');
  return (
    <Card title={t('admin-events:dash_life_title')}>
      <ResourceView resource={slot.resource} retry={slot.retry}>
        {(data) => {
          const rows = order.map((state) => ({ state, count: data.eventsByLifecycle[state] ?? 0 }));
          const largest = Math.max(...rows.map((row) => row.count));
          if (largest === 0)
            return <p className="adm-muted">{t('admin-events:dash_life_empty')}</p>;
          return (
            <ul className="adm-life" aria-label={t('admin-events:dash_life_title')}>
              {rows.map((row) => {
                const name = t(`admin-events:life_${row.state}`);
                return (
                  <li key={row.state} data-empty={row.count === 0 ? '' : undefined}>
                    <span className="adm-life-name" title={name}>
                      {name}
                    </span>
                    <span className="adm-life-track" aria-hidden="true">
                      <span
                        data-state={row.state}
                        style={{ width: `${(row.count / largest) * 100}%` }}
                      />
                    </span>
                    <strong>{integer.format(row.count)}</strong>
                  </li>
                );
              })}
            </ul>
          );
        }}
      </ResourceView>
    </Card>
  );
}
