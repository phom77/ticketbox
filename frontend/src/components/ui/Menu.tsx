import { ChevronDown, MoreHorizontal } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { usePortalTarget } from './portal';

export type MenuItem<T extends string> = {
  value: T;
  label: string;
  icon?: ReactNode;
  /** Shown at the end of the row, for example a CountBadge. */
  trailing?: ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  /** Renders the item as a link. */
  to?: string;
  /** Marks the item for the current page. */
  current?: boolean;
};

const GAP = 8;
const MARGIN = 8;

/**
 * A menu button: keyboard-operable (arrows, Home/End, Escape, Tab), closes when focus leaves and
 * returns focus to its trigger. The list renders in the shell's portal root, positioned to the trigger,
 * so tables and cards cannot clip it.
 */
export function Menu<T extends string>({
  label,
  ariaLabel,
  items,
  onSelect,
  appearance = 'button',
  icon,
  active = false,
  heading,
  disabled,
}: {
  label: string;
  ariaLabel?: string;
  items: MenuItem<T>[];
  onSelect?: (value: T) => void;
  /** button: secondary pill with chevron; pill: navigation pill; overflow: "…" icon button. */
  appearance?: 'button' | 'pill' | 'overflow';
  icon?: ReactNode;
  /** Highlights the trigger, for a "More" navigation menu that holds the current page. */
  active?: boolean;
  heading?: string;
  disabled?: boolean;
}) {
  const target = usePortalTarget();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef<'first' | 'last' | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<CSSProperties | null>(null);

  const entries = useCallback(
    () =>
      Array.from(
        popoverRef.current?.querySelectorAll<HTMLElement>(
          '[role="menuitem"]:not([aria-disabled="true"])',
        ) ?? [],
      ),
    [],
  );

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const node = event.target as Node;
      if (!rootRef.current?.contains(node) && !popoverRef.current?.contains(node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover) return;
    const anchor = trigger.getBoundingClientRect();
    const { width, height } = popover.getBoundingClientRect();
    let top = anchor.bottom + GAP;
    if (top + height > window.innerHeight - MARGIN && anchor.top - GAP - height >= MARGIN)
      top = anchor.top - GAP - height;
    top = Math.max(MARGIN, Math.min(top, window.innerHeight - MARGIN - height));
    let left = anchor.right - width;
    if (left < MARGIN) left = anchor.left;
    left = Math.max(MARGIN, Math.min(left, window.innerWidth - MARGIN - width));
    setPosition({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    place();
    if (focusOnOpen.current) {
      const list = entries();
      (focusOnOpen.current === 'last' ? list[list.length - 1] : list[0])?.focus();
      focusOnOpen.current = null;
    }
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, place, entries]);

  function close(returnFocus = true) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function triggerKey(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      if (!open) focusOnOpen.current = 'first';
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      focusOnOpen.current = event.key === 'ArrowDown' ? 'first' : 'last';
      if (open) {
        const list = entries();
        (event.key === 'ArrowDown' ? list[0] : list[list.length - 1])?.focus();
      } else setOpen(true);
    }
  }

  function menuKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Tab') {
      close();
      return;
    }
    const list = entries();
    const at = list.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    if (event.key === 'ArrowDown') next = (at + 1) % list.length;
    else if (event.key === 'ArrowUp') next = (at - 1 + list.length) % list.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = list.length - 1;
    if (next === null) return;
    event.preventDefault();
    list[next]?.focus();
  }

  return (
    <div className="tb-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`tb-menu-trigger tb-menu-trigger-${appearance}`}
        data-active={active || undefined}
        aria-label={appearance === 'overflow' ? (ariaLabel ?? label) : ariaLabel}
        title={appearance === 'overflow' ? label : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onKeyDown={triggerKey}
        onClick={() => setOpen((current) => !current)}
      >
        {appearance === 'overflow' ? <MoreHorizontal size={18} aria-hidden="true" /> : icon}
        {appearance === 'overflow' ? null : <span className="tb-menu-label">{label}</span>}
        {appearance === 'overflow' ? null : <ChevronDown size={15} aria-hidden="true" />}
      </button>
      {open
        ? createPortal(
            <div
              ref={popoverRef}
              className="tb-popover tb-menu-list"
              role="menu"
              aria-label={heading ?? label}
              style={{
                position: 'fixed',
                ...position,
                visibility: position ? 'visible' : 'hidden',
              }}
              onKeyDown={menuKey}
            >
              {heading ? (
                <span className="tb-menu-heading" aria-hidden="true">
                  {heading}
                </span>
              ) : null}
              {items.map((item) => {
                const content = (
                  <>
                    {item.icon ? <span className="tb-menu-icon">{item.icon}</span> : null}
                    <span className="tb-menu-item-label">{item.label}</span>
                    {item.trailing}
                  </>
                );
                const common = {
                  role: 'menuitem',
                  tabIndex: -1,
                  className: 'tb-menu-item',
                  'data-destructive': item.destructive || undefined,
                  'aria-current': item.current ? ('page' as const) : undefined,
                  'aria-disabled': item.disabled || undefined,
                };
                return item.to && !item.disabled ? (
                  <Link key={item.value} {...common} to={item.to} onClick={() => close(false)}>
                    {content}
                  </Link>
                ) : (
                  <button
                    key={item.value}
                    {...common}
                    type="button"
                    onClick={() => {
                      if (item.disabled) return;
                      close();
                      onSelect?.(item.value);
                    }}
                  >
                    {content}
                  </button>
                );
              })}
            </div>,
            target,
          )
        : null}
    </div>
  );
}
