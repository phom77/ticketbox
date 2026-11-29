import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ManagementApiScope } from '../../api/admin';
import { getOperationsEvent, getOperationsEvents } from '../../api/operations';
import { getManagedEvent } from '../../api/performanceManagement';
import { dateFormatter } from '../../data/formatters';
import { WorkspaceSelect } from '../WorkspaceSelect';

type PerformanceOption = { id: string; startsAt: string | null; venueName: string | null };

const startsFormat = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

/** Performance ids are the ticketing concert ids, so the selected id filters orders and sends reminders. */
export function EventPerformancePicker({
  scope,
  value,
  onChange,
  required = false,
}: {
  scope: ManagementApiScope;
  /** The selected performance id, or '' for none. */
  value: string;
  onChange: (performanceId: string) => void;
  /** Without it, the first option of each select clears the choice. */
  required?: boolean;
}) {
  const { t } = useTranslation();
  const [events, setEvents] = useState<Array<{ id: string; title: string }>>([]);
  const [eventId, setEventId] = useState('');
  const [performances, setPerformances] = useState<PerformanceOption[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getOperationsEvents(scope, { size: 100 }, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setEvents(page.content.map(({ id, title }) => ({ id, title })));
        setFailed(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [scope, attempt]);

  useEffect(() => {
    if (!eventId) return;
    const controller = new AbortController();
    const load =
      scope === 'admin'
        ? getOperationsEvent(eventId, controller.signal)
        : getManagedEvent(eventId, controller.signal);
    load
      .then((event) => {
        if (controller.signal.aborted) return;
        setPerformances(
          event.performances.map(({ id, startsAt, venueName }) => ({ id, startsAt, venueName })),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [scope, eventId]);

  const performanceOptions = useMemo(() => {
    const options = (eventId ? performances : []).map((performance) => ({
      value: performance.id,
      label: [
        performance.startsAt ? startsFormat.format(new Date(performance.startsAt)) : null,
        performance.venueName,
      ]
        .filter(Boolean)
        .join(' · '),
    }));
    // A performance chosen by a link is kept visible until its event is picked.
    if (value && !options.some((option) => option.value === value))
      options.unshift({ value, label: t('admin:ops_pickerLinkedPerformance') });
    return [
      ...(required ? [] : [{ value: '', label: t('admin:ops_pickerAllPerformances') }]),
      ...options,
    ];
  }, [eventId, performances, required, t, value]);

  return (
    <>
      <div className="ops-field ops-field-select">
        <WorkspaceSelect
          label={t('admin:ops_pickerEvent')}
          value={eventId}
          placeholder={t('admin:ops_pickerChooseEvent')}
          options={[
            ...(required ? [] : [{ value: '', label: t('admin:ops_pickerAllEvents') }]),
            ...events.map(({ id, title }) => ({ value: id, label: title })),
          ]}
          onChange={(next) => {
            setEventId(next);
            setPerformances([]);
            onChange('');
          }}
        />
      </div>
      <div className="ops-field ops-field-select">
        <WorkspaceSelect
          label={t('admin:ops_pickerPerformance')}
          value={value}
          placeholder={t('admin:ops_pickerChoosePerformance')}
          disabled={!eventId && !value}
          options={performanceOptions}
          onChange={onChange}
        />
      </div>
      {failed ? (
        <button
          type="button"
          className="admin-secondary-action ops-compact"
          onClick={() => {
            setFailed(false);
            setAttempt((current) => current + 1);
          }}
        >
          {t('admin:ops_pickerRetry')}
        </button>
      ) : null}
    </>
  );
}
