import { useRef, type KeyboardEvent, type ReactNode } from 'react';

export type OptionCardOption<T extends string> = {
  value: T;
  title: ReactNode;
  description?: ReactNode;
  meta?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
};

/** Large selectable cards (radio semantics): one tab stop, arrow keys move the choice. */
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
      className="aud-option-group"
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
            className="aud-option-card"
            data-value={option.value}
            aria-checked={checked}
            disabled={option.disabled}
            tabIndex={option.value === tabStop ? 0 : -1}
            onClick={() => onChange(option.value)}
          >
            {option.icon ? (
              <span className="aud-option-icon" aria-hidden="true">
                {option.icon}
              </span>
            ) : null}
            <span className="aud-option-copy">
              <span className="aud-option-title">{option.title}</span>
              {option.description ? (
                <span className="aud-option-description">{option.description}</span>
              ) : null}
              {option.meta ? <span className="aud-option-meta">{option.meta}</span> : null}
            </span>
            <span className="aud-option-radio" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
