import { useTranslation } from 'react-i18next';
import type { OperationsPerformance } from '../../api/performanceOperations';
import { Badge, type BadgeTone } from '../../components/ui';
import { availabilityLabel, namespace } from './performanceOperationsShared';

const tones: Record<string, BadgeTone> = {
  ON_SALE: 'success',
  SOLD_OUT: 'warning',
  PAUSED: 'warning',
  CANCELLED: 'danger',
  SCHEDULED: 'info',
  SYNCING: 'info',
};

export function SaleStatus({ performance }: { performance: OperationsPerformance }) {
  const { t } = useTranslation(namespace);
  const status = availabilityLabel(performance);
  return <Badge tone={tones[status] ?? 'neutral'}>{t(`sale_${status}`)}</Badge>;
}
