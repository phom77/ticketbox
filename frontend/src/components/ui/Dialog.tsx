import { AlertTriangle, X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useModalScrollLock } from '../../hooks/useModalScrollLock';
import { Button } from './Button';
import { usePortalTarget } from './portal';

const focusable =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * A modal dialog in the shell's portal root: traps focus, closes on Escape or a backdrop click
 * (unless busy), and returns focus to what opened it.
 */
export function Dialog({
  title,
  description,
  onClose,
  children,
  footer,
  size = 'md',
  role = 'dialog',
  busy = false,
  icon,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  role?: 'dialog' | 'alertdialog';
  busy?: boolean;
  icon?: ReactNode;
}) {
  const { t } = useTranslation('ui');
  const target = usePortalTarget();
  const titleId = useId();
  const descriptionId = useId();
  const panel = useRef<HTMLElement>(null);
  useModalScrollLock();

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const first =
      panel.current?.querySelector<HTMLElement>('[data-autofocus]') ??
      panel.current?.querySelector<HTMLElement>(focusable);
    first?.focus();
    return () => opener?.focus?.();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) {
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !panel.current) return;
      const items = Array.from(panel.current.querySelectorAll<HTMLElement>(focusable));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  return createPortal(
    <div
      className="tb-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        ref={panel}
        className="tb-dialog"
        data-size={size}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <header className="tb-dialog-header">
          {icon ? (
            <span className="tb-dialog-icon" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          <div>
            <h2 id={titleId}>{title}</h2>
            {description ? <p id={descriptionId}>{description}</p> : null}
          </div>
          <button
            type="button"
            className="tb-dialog-close"
            aria-label={t('ui:dialog_close')}
            onClick={onClose}
            disabled={busy}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        {children ? <div className="tb-dialog-body">{children}</div> : null}
        {footer ? <footer className="tb-dialog-footer">{footer}</footer> : null}
      </section>
    </div>,
    target,
  );
}

/** Confirms a consequential action. Same contract as the old AdminConfirmDialog. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel,
  loading = false,
  destructive = true,
  children,
  confirmDisabled = false,
  onConfirm,
  onClose,
}: {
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
}) {
  const { t } = useTranslation('ui');
  return (
    <Dialog
      role="alertdialog"
      size="sm"
      title={title}
      description={description}
      onClose={onClose}
      busy={loading}
      icon={destructive ? <AlertTriangle size={20} /> : undefined}
      footer={
        <>
          <Button onClick={onClose} disabled={loading} data-autofocus="">
            {cancelLabel ?? t('ui:dialog_cancel')}
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
            disabled={confirmDisabled}
          >
            {confirmLabel ?? t('ui:dialog_confirm')}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}
