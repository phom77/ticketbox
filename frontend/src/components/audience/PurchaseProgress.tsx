import { Check } from 'lucide-react';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import './purchase.css';

export type PurchaseStep = 'date' | 'queue' | 'tickets' | 'checkout' | 'done';

const labels: Record<PurchaseStep, string> = {
  date: 'customer:purchaseProgress_chooseDate',
  queue: 'customer:purchaseProgress_queue',
  tickets: 'customer:purchaseProgress_tickets',
  checkout: 'customer:purchaseProgress_checkout',
  done: 'customer:purchaseProgress_done',
};

/** The waiting room shows four dots on the dark stage; the cobalt bar shows three pills. */
const sequences: Record<'dots' | 'bar', PurchaseStep[]> = {
  dots: ['date', 'queue', 'tickets', 'checkout'],
  bar: ['queue', 'tickets', 'checkout'],
};

/**
 * The buyer purchase steps, with the current one marked for assistive technology.
 * `dots` (waiting room, on the dark stage) and `bar` (ticket selection, in the cobalt bar).
 */
export function PurchaseProgress({
  current,
  variant = 'dots',
}: {
  current: PurchaseStep;
  variant?: 'dots' | 'bar';
}) {
  const { t } = useTranslation();
  const steps = sequences[variant];
  const found = steps.indexOf(current);
  const index = found >= 0 ? found : current === 'done' ? steps.length : 0;
  const label = (step: PurchaseStep) =>
    variant === 'bar' && step === 'checkout' ? 'customer:purchaseProgress_payment' : labels[step];

  return (
    <div className="purchase-progress" data-variant={variant}>
      <p className="sr-only">
        {t('customer:purchaseProgress_stepOf', {
          current: Math.min(index + 1, steps.length),
          total: steps.length,
          step: t(label(steps[Math.min(index, steps.length - 1)])),
        })}
      </p>
      <ol aria-label={t('customer:purchaseProgress_label')}>
        {steps.map((step, position) => {
          const state = position < index ? 'complete' : position === index ? 'current' : 'upcoming';
          return (
            <Fragment key={step}>
              <li data-state={state} aria-current={state === 'current' ? 'step' : undefined}>
                <span className="purchase-progress-marker" aria-hidden="true">
                  {variant === 'bar' ? (
                    state === 'complete' ? (
                      <Check size={14} strokeWidth={3} />
                    ) : (
                      position + 1
                    )
                  ) : null}
                </span>
                <span className="purchase-progress-label">{t(label(step))}</span>
                {state === 'complete' ? (
                  <span className="sr-only"> {t('customer:purchaseProgress_completed')}</span>
                ) : null}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </div>
  );
}
