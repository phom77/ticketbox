import { translate } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { ModalPortal } from '../feedback/ModalPortal';

type AdminConfirmDialogProps = {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  destructive?: boolean;
  /** Extra content under the description, such as a required reason field. */
  children?: ReactNode;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export function AdminConfirmDialog({
  title,
  description,
  confirmLabel = translate('shared:adminConfirmDialog_xoa'),
  cancelLabel,
  loading = false,
  destructive = true,
  children,
  confirmDisabled = false,
  onConfirm,
  onClose,
}: AdminConfirmDialogProps) {
  useTranslation();
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !loading) onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [loading, onClose]);

  return (
    <ModalPortal>
      <div
        className="admin-dialog-backdrop"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !loading) onClose();
        }}
      >
        <section
          className="admin-confirm-dialog"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
        >
          <header>
            <span className="admin-confirm-icon">
              <AlertTriangle aria-hidden="true" size={21} />
            </span>
            <button
              type="button"
              aria-label={translate('shared:adminConfirmDialog_dong')}
              onClick={onClose}
              disabled={loading}
            >
              <X aria-hidden="true" size={19} />
            </button>
          </header>
          <div className="admin-confirm-content">
            <span>{translate('shared:adminConfirmDialog_yeuCauXacNhan')}</span>
            <h2 id={titleId}>{title}</h2>
            <p id={descriptionId}>{description}</p>
            {children}
          </div>
          <footer>
            <button
              ref={cancelRef}
              className="admin-secondary-action"
              type="button"
              onClick={onClose}
              disabled={loading}
            >
              {cancelLabel ?? translate('shared:adminConfirmDialog_huy')}
            </button>
            <button
              className={destructive ? 'admin-danger-action' : 'admin-primary-action'}
              type="button"
              onClick={onConfirm}
              disabled={loading || confirmDisabled}
            >
              {loading ? translate('shared:adminConfirmDialog_dangXuLy') : confirmLabel}
            </button>
          </footer>
        </section>
      </div>
    </ModalPortal>
  );
}
