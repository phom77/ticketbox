import { useTranslation } from 'react-i18next';
import type { BatchLogStatus } from '../../api/admin';
import { Badge } from '../../components/ui';
import type { BadgeTone } from '../../components/ui/statusTones';
import { statusLabel } from './batchLabels';

const tones: Record<BatchLogStatus, BadgeTone> = {
  PENDING: 'info',
  RUNNING: 'info',
  SUCCESS: 'success',
  PARTIAL: 'warning',
  FAILED: 'danger',
  SKIPPED: 'neutral',
};

export function BatchStatus({ status }: { status: BatchLogStatus }) {
  useTranslation();
  return <Badge tone={tones[status]}>{statusLabel(status)}</Badge>;
}
