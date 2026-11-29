import { useState, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  periodError,
  periodPresets,
  presetOf,
  presetRange,
  type PeriodPreset,
} from './salesPeriod';

/** Period presets, the custom date form and its validation message, with room for actions beside the presets. */
export function SalesPeriodControls({
  from,
  to,
  today,
  onApply,
  actions,
}: {
  from: string;
  to: string;
  today: string;
  onApply: (range: { from: string; to: string }) => void;
  actions?: ReactNode;
}) {
  const { t } = useTranslation();
  const preset = presetOf(from, to, today);
  const [custom, setCustom] = useState(preset === 'custom');
  const [draft, setDraft] = useState({ from, to });
  const [draftError, setDraftError] = useState<ReturnType<typeof periodError>>();
  const error = periodError(from, to);

  function choosePreset(next: PeriodPreset) {
    if (next === 'custom') {
      setCustom(true);
      setDraft({ from, to });
      return;
    }
    setCustom(false);
    setDraftError(undefined);
    onApply(presetRange(next, today));
  }

  function applyDates(event: FormEvent) {
    event.preventDefault();
    const failure = periodError(draft.from, draft.to);
    setDraftError(failure);
    if (!failure) onApply({ from: draft.from, to: draft.to });
  }

  const errorText = (failure: 'invalid' | 'reversed' | 'tooLong') =>
    failure === 'tooLong'
      ? t('operations-reports:salesPeriodTooLong', { days: 1096 })
      : t(`operations-reports:salesPeriod_${failure}`);

  return (
    <>
      <div className="sales-toolbar">
        <div
          className="sales-presets"
          role="group"
          aria-label={t('operations-reports:salesPeriod')}
        >
          {periodPresets.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={
                option === 'custom' ? custom || preset === 'custom' : !custom && preset === option
              }
              onClick={() => choosePreset(option)}
            >
              {t(`operations-reports:salesPreset_${option}`)}
            </button>
          ))}
        </div>
        {actions}
      </div>
      {(custom || preset === 'custom') && (
        <form className="revenue-date-form" onSubmit={applyDates} noValidate>
          <label className="admin-field">
            <span>{t('operations-reports:salesFrom')}</span>
            <input
              type="date"
              value={draft.from}
              aria-invalid={!!draftError}
              onChange={(event) => setDraft({ ...draft, from: event.target.value })}
            />
          </label>
          <label className="admin-field">
            <span>{t('operations-reports:salesTo')}</span>
            <input
              type="date"
              value={draft.to}
              aria-invalid={!!draftError}
              onChange={(event) => setDraft({ ...draft, to: event.target.value })}
            />
          </label>
          <button className="admin-secondary-action" type="submit">
            {t('operations-reports:salesApply')}
          </button>
        </form>
      )}
      {(draftError || error) && (
        <p className="revenue-date-error" role="alert">
          {errorText((draftError ?? error)!)}
        </p>
      )}
    </>
  );
}
