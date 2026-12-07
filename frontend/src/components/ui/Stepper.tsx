import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Numbered steps of a guided flow. Completed steps can be revisited when `onSelect` is given. */
export function Stepper({
  label,
  steps,
  current,
  onSelect,
  isDone,
  canSelect,
}: {
  label: string;
  steps: { key: string; label: string }[];
  /** Zero-based index of the current step. */
  current: number;
  onSelect?: (index: number) => void;
  /** Overrides which steps read as completed (default: every step before the current one). */
  isDone?: (index: number) => boolean;
  /** Overrides which other steps can be opened (default: completed steps). */
  canSelect?: (index: number) => boolean;
}) {
  const { t } = useTranslation('ui');
  return (
    <ol className="tb-stepper" aria-label={label}>
      {steps.map((step, index) => {
        const state =
          index === current
            ? 'current'
            : (isDone ? isDone(index) : index < current)
              ? 'done'
              : 'todo';
        const selectable =
          Boolean(onSelect) &&
          index !== current &&
          (canSelect ? canSelect(index) : state === 'done');
        const content = (
          <>
            <span className="tb-stepper-index" aria-hidden="true">
              {state === 'done' ? <Check size={13} /> : index + 1}
            </span>
            <span>{step.label}</span>
            {state === 'done' ? <span className="sr-only">{t('ui:stepper_done')}</span> : null}
          </>
        );
        return (
          <li
            key={step.key}
            data-state={state}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            {selectable ? (
              <button type="button" onClick={() => onSelect?.(index)}>
                {content}
              </button>
            ) : (
              <span className="tb-stepper-step">{content}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
