import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { OperationsPerformance } from '../../api/performanceOperations';
import { namespace, operatingDate, type Action } from './performanceOperationsShared';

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
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    node?.showModal();
    return () => {
      node?.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  const operation = t(`action_${action.kind}`);
  return (
    <dialog
      className="performance-ops-dialog"
      ref={dialog}
      aria-labelledby="operation-confirm-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onDismiss();
      }}
    >
      <h2 id="operation-confirm-title">{operation}</h2>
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
        <p role="alert" className="performance-ops-error">
          {error}
        </p>
      )}
      <div className="performance-ops-dialog-actions">
        <button
          type="button"
          className="button button-secondary"
          autoFocus
          disabled={busy}
          onClick={onDismiss}
        >
          {t('performance-operations:backToReview')}
        </button>
        <button
          type="button"
          className="button button-primary"
          data-danger={action.kind === 'CANCEL'}
          disabled={busy}
          onClick={onConfirm}
        >
          {busy ? t('performance-operations:sending') : operation}
        </button>
      </div>
    </dialog>
  );
}
