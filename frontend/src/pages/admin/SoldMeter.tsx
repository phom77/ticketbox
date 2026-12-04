import { useTranslation } from 'react-i18next';
import { MeterBar } from '../../components/ui';
import { formatPercent, integer } from '../../features/reporting/salesFormat';

/** Tickets sold of capacity as text and a meter, for directory rows and sell-through tables. */
export function SoldMeter({ sold, capacity }: { sold: number; capacity: number }) {
  const { t } = useTranslation('admin-events');
  const share = capacity > 0 ? Math.min(100, (sold / capacity) * 100) : 0;
  return (
    <span className="adm-sold">
      <span className="adm-sold-text">
        {t('admin-events:sold_of', {
          sold: integer.format(sold),
          capacity: integer.format(capacity),
        })}
        <span className="adm-sold-share"> · {formatPercent(share)}</span>
      </span>
      <MeterBar
        value={sold}
        max={capacity}
        label={t('admin-events:sold_bar')}
        valueText={t('admin-events:sold_percent', { percent: formatPercent(share) })}
      />
    </span>
  );
}
