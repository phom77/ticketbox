import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export type OptionCardOption<T extends string> = {
  value: T;
  title: ReactNode;
  description?: ReactNode;
  /** A short line under the description, such as "Best for general admission". */
  meta?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
};

/**
 * Large selectable cards for choosing one of a few paths (radio semantics): one tab stop, arrow keys move
 * the choice, and the selected card carries a single visible focus ring.
 */
export function OptionCardGroup<T extends string>({
  label,
  value,
  onChange,
  options,
  columns,
}: {
  label: string;
  value: T | null;
  onChange: (value: T) => void;
  options: OptionCardOption<T>[];
  /** Fixed column count; by default the cards fill the available width. */
  columns?: 1 | 2 | 3;
}) {
  const group = useRef<HTMLDivElement>(null);
  const enabled = options.filter((option) => !option.disabled);
  const tabStop = enabled.some((option) => option.value === value)
    ? value
    : (enabled[0]?.value ?? null);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step || !enabled.length) return;
    event.preventDefault();
    const index = enabled.findIndex((option) => option.value === tabStop);
    const next = enabled[(index + step + enabled.length) % enabled.length];
    onChange(next.value);
    group.current
      ?.querySelector<HTMLElement>('[data-value="' + CSS.escape(next.value) + '"]')
      ?.focus();
  }

  return (
    <div
      ref={group}
      className="tb-option-group"
      role="radiogroup"
      aria-label={label}
      data-columns={columns}
      onKeyDown={onKeyDown}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            className="tb-option-card"
            data-value={option.value}
            aria-checked={checked}
            disabled={option.disabled}
            tabIndex={option.value === tabStop ? 0 : -1}
            onClick={() => onChange(option.value)}
          >
            {option.icon ? (
              <span className="tb-option-icon" aria-hidden="true">
                {option.icon}
              </span>
            ) : null}
            <span className="tb-option-copy">
              <span className="tb-option-title">{option.title}</span>
              {option.description ? (
                <span className="tb-option-description">{option.description}</span>
              ) : null}
              {option.meta ? <span className="tb-option-meta">{option.meta}</span> : null}
            </span>
            <span className="tb-option-radio" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
