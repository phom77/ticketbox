import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** Numbered steps of a guided flow. Completed steps can be revisited when `onSelect` is given. */
export function Stepper({
  label,
  steps,
  current,
  onSelect,
}: {
  label: string;
  steps: { key: string; label: string }[];
  /** Zero-based index of the current step. */
  current: number;
  onSelect?: (index: number) => void;
}) {
  const { t } = useTranslation('ui');
  return (
    <ol className="tb-stepper" aria-label={label}>
      {steps.map((step, index) => {
        const state = index < current ? 'done' : index === current ? 'current' : 'todo';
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
            {onSelect && state === 'done' ? (
              <button type="button" onClick={() => onSelect(index)}>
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
