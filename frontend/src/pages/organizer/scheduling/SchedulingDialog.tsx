import { useEffect, useRef, type ReactNode } from 'react';
import { Dialog } from '../../../components/ui';
import './scheduling.css';

/** A scheduling dialog on the shared Dialog: focus moves to the first field, Escape closes unless busy. */
export function SchedulingDialog({
  title,
  description,
  onClose,
  busy,
  children,
  wide,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
  wide?: boolean;
}) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The shared Dialog focuses its first control on mount; the first field is the better start here.
    const id = window.setTimeout(
      () => body.current?.querySelector<HTMLElement>('input, select, button')?.focus(),
      0,
    );
    return () => window.clearTimeout(id);
  }, []);
  return (
    <Dialog
      title={title}
      description={description}
      onClose={onClose}
      busy={busy}
      size={wide ? 'lg' : 'md'}
    >
      <div ref={body}>{children}</div>
    </Dialog>
  );
}
