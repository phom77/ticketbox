import { useTranslation } from 'react-i18next';
import type { OperationsPerformance } from '../../api/performanceOperations';
import { availabilityLabel, namespace } from './performanceOperationsShared';

export function SaleStatus({ performance }: { performance: OperationsPerformance }) {
  const { t } = useTranslation(namespace);
  const status = availabilityLabel(performance);
  return (
    <span className="performance-ops-status" data-status={status}>
      {t(`sale_${status}`)}
    </span>
  );
}
