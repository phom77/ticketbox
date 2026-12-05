import { useTranslation } from 'react-i18next';
import { formatPercent, integer } from '../../../features/reporting/salesFormat';

/** The legacy sold bar, still used by the unmigrated performance directory. New screens use SoldMeter. */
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
