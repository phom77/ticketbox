import { useTranslation } from 'react-i18next';
import type { DisplayMoney } from './useDisplayMoney';

/** Says that USD was chosen but is unavailable, so amounts stay in VND. Renders nothing otherwise. */
export function CurrencyNote({ display }: { display: DisplayMoney }) {
  const { t } = useTranslation();
  if (display.rate) return null;
  if (display.rateMissing) {
    return (
      <p className="sales-note currency-note" role="status">
        {t('operations-reports:currencyRateMissing')}
      </p>
    );
  }
  if (display.rateError) {
    return (
      <p className="sales-note currency-note" role="status">
        {t('operations-reports:currencyRateError')}
      </p>
    );
  }
  return null;
}
