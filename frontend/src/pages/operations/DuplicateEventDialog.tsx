import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { getManagedEvent, type ManagedEvent } from '../../api/performanceManagement';
import { duplicateEvent } from '../../api/performanceScheduling';
import type { OperationsEventRow } from '../../api/operations';
import { Button, Callout, Dialog, Field, TextInput } from '../../components/ui';
import { DateTimePicker } from '../../components/date/DateTimePicker';
import {
  DEFAULT_PERFORMANCE_TIME_ZONE,
  resolvePerformanceDateTime,
  toPerformanceLocalDateTime,
} from '../../features/performance/performanceDateTime';

import './duplicateEventDialog.css';

const WEEK = 7 * 86_400_000;

/**
 * Starts a new draft event from an existing one: a new title and, optionally, copies of its performances as drafts
 * that start at the chosen date (in the venue's time zone). Copies are drafts and need review before sale.
 */
export function DuplicateEventDialog({
  source,
  onDone,
  onClose,
}: {
  source: OperationsEventRow;
  onDone: (created: ManagedEvent) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('concert-directory');
  const [title, setTitle] = useState(
    t('concert-directory:duplicateCopyName', { title: source.title }),
  );
  const [include, setInclude] = useState(false);
  const [zone, setZone] = useState<string | null>(null);
  const [start, setStart] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [titleError, setTitleError] = useState('');

  // The venue's time zone comes from the event's own performances.
  useEffect(() => {
    const controller = new AbortController();
    getManagedEvent(source.id, controller.signal)
      .then((event) => {
        if (!controller.signal.aborted)
          setZone(event.performances[0]?.timezone ?? DEFAULT_PERFORMANCE_TIME_ZONE);
      })
      .catch(() => {
        if (!controller.signal.aborted) setZone(DEFAULT_PERFORMANCE_TIME_ZONE);
      });
    return () => controller.abort();
  }, [source.id]);

  useEffect(() => {
    if (zone === null || start) return;
    const base = source.nextStartsAt ? Date.parse(source.nextStartsAt) : Date.now();
    setStart(
      toPerformanceLocalDateTime(new Date(Math.max(base, Date.now()) + WEEK).toISOString(), zone),
    );
  }, [zone, start, source.nextStartsAt]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!title.trim()) return setTitleError(t('concert-directory:duplicateTitleRequired'));
    setTitleError('');
    let firstStartsAt: string | null = null;
    if (include) {
      const resolved = resolvePerformanceDateTime(start, zone ?? DEFAULT_PERFORMANCE_TIME_ZONE);
      if (!resolved.ok || !resolved.instant)
        return setError(t('concert-directory:duplicateDateNeeded'));
      if (Date.parse(resolved.instant) <= Date.now())
        return setError(t('concert-directory:duplicateDateFuture'));
      firstStartsAt = resolved.instant;
    }
    setBusy(true);
    try {
      onDone(
        await duplicateEvent(source.id, {
          title: title.trim(),
          includePerformances: include,
          firstStartsAt,
        }),
      );
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message
          ? failure.message
          : t('concert-directory:duplicateFailed'),
      );
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={t('concert-directory:duplicateTitle')}
      description={t('concert-directory:duplicateDescription', { title: source.title })}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t('concert-directory:duplicateCancel')}
          </Button>
          <Button variant="primary" type="submit" form="duplicate-event-form" loading={busy}>
            {t('concert-directory:duplicateSubmit')}
          </Button>
        </>
      }
    >
      <form id="duplicate-event-form" className="org-duplicate" onSubmit={(e) => void submit(e)}>
        <Field label={t('concert-directory:duplicateName')} error={titleError} required>
          <TextInput
            value={title}
            maxLength={500}
            disabled={busy}
            data-autofocus=""
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <label className="org-duplicate-check">
          <input
            type="checkbox"
            checked={include}
            disabled={busy || zone === null || source.performanceCount === 0}
            onChange={(event) => setInclude(event.target.checked)}
          />
          <span>
            <strong>{t('concert-directory:duplicateInclude')}</strong>
            <span className="org-duplicate-help">
              {source.performanceCount === 0
                ? t('concert-directory:duplicateNoPerformances')
                : t('concert-directory:duplicateIncludeHelp')}
            </span>
          </span>
        </label>
        {include && zone && start && (
          <DateTimePicker
            name="firstStartsAt"
            label={t('concert-directory:duplicateFirstDate')}
            value={start}
            onChange={setStart}
            timeZone={zone}
            required
            disabled={busy}
          />
        )}
        {error && <Callout tone="danger" role="alert" title={error} />}
      </form>
    </Dialog>
  );
}
