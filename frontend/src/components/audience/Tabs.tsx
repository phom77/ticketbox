import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { CountBadge } from './Badge';
import type { BadgeTone } from './statusTones';

export type SegmentOption<T extends string> = {
  value: T;
  label: ReactNode;
  count?: number;
  countTone?: BadgeTone;
  disabled?: boolean;
};

function moveFocus(event: KeyboardEvent<HTMLElement>, group: HTMLElement | null) {
  const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'ArrowDown', 'ArrowUp'];
  if (!group || !keys.includes(event.key)) return null;
  const items = Array.from(group.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
  const at = items.indexOf(document.activeElement as HTMLButtonElement);
  let next = at;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (at + 1) % items.length;
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp')
    next = (at - 1 + items.length) % items.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = items.length - 1;
  event.preventDefault();
  items[next]?.focus();
  return items[next] ?? null;
}

/**
 * One choice among a few options that filter the same view. A radio group with arrow-key navigation,
 * drawn as the mockups' underline tabs (default) or as outlined chips.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  appearance = 'tabs',
}: {
  label: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  appearance?: 'tabs' | 'chips' | 'segmented';
}) {
  const group = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      className="aud-segmented"
      data-appearance={appearance === 'chips' ? 'chips' : 'tabs'}
      onKeyDown={(event) => {
        const target = moveFocus(event, group.current);
        if (target?.dataset.value) onChange(target.dataset.value as T);
      }}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            data-value={option.value}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
          >
            {option.label}
            <CountBadge
              count={option.count}
              tone={checked ? 'info' : (option.countTone ?? 'neutral')}
            />
          </button>
        );
      })}
    </div>
  );
}

/** Tabs that switch between panels of one record. Give each panel id={`${idPrefix}-${value}`} and role="tabpanel". */
export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  idPrefix,
}: {
  label: string;
  tabs: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  idPrefix: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      className="aud-tabs"
      onKeyDown={(event) => {
        const target = moveFocus(event, list.current);
        if (target?.dataset.value) onChange(target.dataset.value as T);
      }}
    >
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.value}`}
            aria-selected={selected}
            aria-controls={`${idPrefix}-${tab.value}`}
            tabIndex={selected ? 0 : -1}
            data-value={tab.value}
            disabled={tab.disabled}
            onClick={() => onChange(tab.value)}
          >
            {tab.label}
            <CountBadge count={tab.count} tone={tab.countTone ?? 'neutral'} />
          </button>
        );
      })}
    </div>
  );
}

/** Toggle chips for filters: each chip is an independent pressed/unpressed button. */
export function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="aud-chip" aria-pressed={pressed} onClick={onClick}>
      {children}
    </button>
  );
}
