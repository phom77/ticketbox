import { useTranslation } from 'react-i18next';
import { dateFormatter, numberFormatter } from '../../data/formatters';
import { InfoTip } from '../../components/InfoTip';
import type { DisplayMoney } from './useDisplayMoney';

const rateFormat = numberFormatter({ minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rateDate = dateFormatter({ dateStyle: 'medium', timeZone: 'UTC' });

/** Says which rate converted the amounts on screen, or that USD is unavailable. Renders nothing for VND. */
export function CurrencyNote({ display }: { display: DisplayMoney }) {
  const { t } = useTranslation();
  if (display.rate) {
    return (
      <p className="sales-note currency-note" role="note">
        {t('operations-reports:currencyUsdNote', {
          rate: rateFormat.format(display.rate.vndPerUsd),
          date: rateDate.format(new Date(`${display.rate.effectiveFrom}T00:00:00Z`)),
        })}
        <InfoTip label={t('operations-reports:currencyUsdInfoLabel')}>
          {t('operations-reports:currencyUsdInfo')}
        </InfoTip>
      </p>
    );
  }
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
