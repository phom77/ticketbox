import { useTranslation } from 'react-i18next';
import type { OperationsPerformance } from '../../api/performanceOperations';
import { Button, Dialog } from '../../components/ui';
import { namespace, operatingDate, type Action } from './performanceOperationsShared';
import './adminLiveOps.css';

/** The last step before a disruption, resume or completion: what changes and what follows. */
export function OperationConfirmation({
  action,
  performance,
  busy,
  error,
  onConfirm,
  onDismiss,
}: {
  action: Action;
  performance: OperationsPerformance;
  busy: boolean;
  error: string;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation(namespace);
  const operation = t(`action_${action.kind}`);
  return (
    <Dialog
      size="sm"
      title={operation}
      onClose={onDismiss}
      busy={busy}
      footer={
        <>
          <Button data-autofocus="" disabled={busy} onClick={onDismiss}>
            {t('performance-operations:backToReview')}
          </Button>
          <Button
            variant={action.kind === 'CANCEL' ? 'danger' : 'primary'}
            loading={busy}
            onClick={onConfirm}
          >
            {busy ? t('performance-operations:sending') : operation}
          </Button>
        </>
      }
    >
      <div className="lo-dialog-facts">
        <p>
          <strong>{performance.title}</strong>
          <br />
          {operatingDate(performance.startsAt, performance)} · {performance.venueName}
        </p>
        {action.kind === 'POSTPONE' && (
          <p>
            {t('performance-operations:newStart', {
              time: operatingDate(action.startsAt, performance),
            })}
          </p>
        )}
        <p>{t(`consequence_${action.kind}`)}</p>
        {error && (
          <p role="alert" className="lo-dialog-error">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
