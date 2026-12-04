import { translate } from '../../i18n';
import { useTranslation } from 'react-i18next';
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
import './ActionMenu.css';
import { Check, ChevronDown, MoreHorizontal } from 'lucide-react';

type ActionMenuProps<T extends string> = {
  label: string;
  ariaLabel?: string;
  options: Array<{
    value: T;
    label: string;
    destructive?: boolean;
    disabled?: boolean;
    icon?: ReactNode;
  }>;
  disabled?: boolean;
  onSelect: (value: T) => void;
  /** "select" picks a next state; "overflow" is a "More" button for secondary actions. */
  variant?: 'select' | 'overflow';
};

const GAP = 6;
const MARGIN = 8;

/**
 * The shared menu button: keyboard-operable, closes when focus leaves and returns focus to its trigger.
 * The list renders in a portal and is positioned to the trigger, so scrolling tables cannot clip it.
 */
export function ActionMenu<T extends string>({
  label,
  ariaLabel,
  options,
  disabled,
  onSelect,
  variant = 'select',
}: ActionMenuProps<T>) {
  useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const focusOnOpen = useRef<'first' | 'last' | null>(null);
  const [open, setOpen] = useState(false);
  const overflow = variant === 'overflow';

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !popoverRef.current?.contains(target))
        setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  useEffect(() => {
    if (!open || !focusOnOpen.current) return;
    const list = items();
    (focusOnOpen.current === 'last' ? list[list.length - 1] : list[0])?.focus();
    focusOnOpen.current = null;
  }, [open]);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const popover = popoverRef.current;
    if (!trigger || !popover) return;
    const anchor = trigger.getBoundingClientRect();
    const { width, height } = popover.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    // Open below; flip above when there is no room below and more room above.
    let top = anchor.bottom + GAP;
    if (top + height > viewportHeight - MARGIN && anchor.top - GAP - height >= MARGIN)
      top = anchor.top - GAP - height;
    top = Math.max(MARGIN, Math.min(top, viewportHeight - MARGIN - height));
    // Align to the trigger's end edge; flip to its start edge near the left of the viewport.
    let left = anchor.right - width;
    if (left < MARGIN) left = anchor.left;
    left = Math.max(MARGIN, Math.min(left, viewportWidth - MARGIN - width));
    setPosition({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, place]);

  function items() {
    return Array.from(
      popoverRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ??
        [],
    );
  }

  function openWith(target: 'first' | 'last') {
    focusOnOpen.current = target;
    setOpen(true);
  }

  function triggerKey(event: KeyboardEvent) {
    if (disabled) return;
    if (event.key === 'Enter' || event.key === ' ') {
      // The button's own click toggles the menu; ask it to move focus into the list when it opens.
      if (!open) focusOnOpen.current = 'first';
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (open) items()[0]?.focus();
      else openWith('first');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (open) items().pop()?.focus();
      else openWith('last');
    }
  }

  function menuKey(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === 'Tab') {
      // Hand focus back to the trigger so Tab continues from the menu's place in the page.
      triggerRef.current?.focus();
      setOpen(false);
      return;
    }
    const list = items();
    if (!list.length) return;
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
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
    <div
      className={overflow ? 'overflow-menu' : `action-menu ${open ? 'is-open' : ''}`}
      ref={rootRef}
      onBlur={(event) => {
        const to = event.relatedTarget as Node | null;
        if (open && to && !rootRef.current?.contains(to) && !popoverRef.current?.contains(to))
          setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className={overflow ? 'button button-secondary' : undefined}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onKeyDown={triggerKey}
        onClick={() => setOpen((current) => !current)}
      >
        {overflow && <MoreHorizontal size={17} aria-hidden="true" />}
        {label}
        {!overflow && <ChevronDown aria-hidden="true" size={16} />}
      </button>
      {open
        ? createPortal(
            <div
              ref={popoverRef}
              className={`action-menu-layer ${overflow ? 'overflow-menu-list' : 'action-menu-popover'}`}
              style={{
                position: 'fixed',
                ...position,
                visibility: position ? 'visible' : 'hidden',
              }}
              role="menu"
              onKeyDown={menuKey}
            >
              {!overflow && <span>{translate('shared:actionMenu_chonTrangThaiTiepTheo')}</span>}
              {options.map((option) => (
                <button
                  key={option.value}
                  className={option.destructive ? 'is-destructive' : ''}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  disabled={option.disabled}
                  onClick={() => {
                    setOpen(false);
                    triggerRef.current?.focus();
                    onSelect(option.value);
                  }}
                >
                  {option.icon ?? (overflow ? null : <Check aria-hidden="true" size={15} />)}
                  {option.label}
                </button>
              ))}
            </div>,
            triggerRef.current?.closest('.operations-shell') ??
              triggerRef.current?.closest('.tb-shell')?.querySelector('.tb-portal-root') ??
              document.body,
          )
        : null}
    </div>
  );
}
