import { useTranslation } from 'react-i18next';
import type { periodError } from './salesPeriod';

/** The message for a range the reports cannot use, for the date popover and for inline notices. */
export function usePeriodMessage() {
  const { t } = useTranslation();
  return (failure: NonNullable<ReturnType<typeof periodError>>) =>
    failure === 'tooLong'
      ? t('operations-reports:salesPeriodTooLong', { days: 1096 })
      : t(`operations-reports:salesPeriod_${failure}`);
}
