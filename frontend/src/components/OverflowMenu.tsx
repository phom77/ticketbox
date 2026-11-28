import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MoreHorizontal } from 'lucide-react';

/** A "More" button that opens a short menu of secondary actions. Children are `role="menuitem"` buttons. */
export function OverflowMenu({
  label,
  disabled,
  children,
}: {
  label: string;
  disabled?: boolean;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  function items() {
    return Array.from(
      root.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );
  }

  return (
    <div
      className="overflow-menu"
      ref={root}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false);
          trigger.current?.focus();
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const list = items();
          if (!list.length) return;
          event.preventDefault();
          if (!open) {
            setOpen(true);
            return;
          }
          const at = list.indexOf(document.activeElement as HTMLButtonElement);
          const next = event.key === 'ArrowDown' ? at + 1 : at - 1;
          list[(next + list.length) % list.length]?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="button button-secondary"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <MoreHorizontal size={17} aria-hidden="true" />
        {label}
      </button>
      {open && (
        <div className="overflow-menu-list" role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}
