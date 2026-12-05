import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Plus } from 'lucide-react';
import {
  createPerformance,
  createVenue,
  updatePerformanceSchedule,
  type ManagedPerformance,
  type Venue,
} from '../../api/performanceManagement';
import { ApiClientError } from '../../api/client';
import { Button, Callout, Card, Field, TextInput } from '../../components/ui';
import {
  PerformanceDateTimeField,
  PerformanceTimeZoneField,
} from '../../features/performance/PerformanceDateTimeField';
import {
  DEFAULT_PERFORMANCE_TIME_ZONE,
  resolvePerformanceDateTime,
  toPerformanceLocalDateTime,
} from '../../features/performance/performanceDateTime';

const dateFields = ['startsAt', 'endsAt', 'doorsOpenAt', 'saleStartAt', 'saleEndAt'] as const;
type DateField = (typeof dateFields)[number];
type Dates = Record<DateField, string>;
type FieldErrors = Partial<Record<DateField, string>>;

export function PerformanceScheduleForm({
  eventId,
  performance,
  reuseFrom,
  venues,
  venueLoadError,
  onRetryVenues,
  onVenueCreated,
  onSave,
  onDirtyChange,
  onBusyChange,
  onReload,
}: {
  eventId: string;
  performance?: ManagedPerformance;
  reuseFrom?: ManagedPerformance;
  venues: Venue[] | null;
  venueLoadError: string;
  onReload: () => void;
  onRetryVenues: () => void;
  onVenueCreated: (venue: Venue) => void;
  onSave: (performance: ManagedPerformance) => void | Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const { t } = useTranslation('performances');
  const [timezone, setTimezone] = useState(performance?.timezone ?? DEFAULT_PERFORMANCE_TIME_ZONE);
  const [dates, setDates] = useState(
    () =>
      Object.fromEntries(
        dateFields.map((field) => [
          field,
          toPerformanceLocalDateTime(performance?.[field], timezone),
        ]),
      ) as Dates,
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [venueSpaceId, setVenueSpaceId] = useState(performance?.venueSpaceId ?? '');
  const [maxPerAccount, setMaxPerAccount] = useState(String(performance?.maxPerAccount ?? 4));
  const [reusedVenue, setReusedVenue] = useState(false);
  const [shortcutError, setShortcutError] = useState('');
  const [venueError, setVenueError] = useState('');
  const [addingVenue, setAddingVenue] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [missingVenue, setMissingVenue] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [changingZone, setChangingZone] = useState(false);
  const [zoneChosen, setZoneChosen] = useState(Boolean(performance));
  const touched = useRef(new Set<DateField>());
  const venueFormId = useId();
  const venueForm = useRef<HTMLFormElement>(null);
  const venueToggle = useRef<HTMLButtonElement>(null);
  const venueSelect = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (addingVenue) venueForm.current?.querySelector('input')?.focus();
  }, [addingVenue]);

  function setLoading(value: boolean) {
    setBusy(value);
    onBusyChange(value);
  }

  async function saveVenue(submit: FormEvent<HTMLFormElement>) {
    submit.preventDefault();
    const values = new FormData(submit.currentTarget);
    const name = String(values.get('venueName')).trim();
    const address = String(values.get('address')).trim();
    const spaceName = String(values.get('spaceName')).trim();
    if (!name || !address || !spaceName) {
      setVenueError(t('performances:venueFieldsRequired'));
      return;
    }
    setLoading(true);
    setVenueError('');
    try {
      const created = await createVenue({ name, address, spaceName });
      onVenueCreated(created);
      setVenueSpaceId(created.spaces[0].id);
      setMissingVenue(false);
      setReusedVenue(false);
      onDirtyChange(true);
      setAddingVenue(false);
      requestAnimationFrame(() => venueSelect.current?.focus());
    } catch (failure) {
      setVenueError(failure instanceof Error ? failure.message : t('performances:saveFailed'));
    } finally {
      setLoading(false);
    }
  }

  async function saveSchedule(submit: FormEvent<HTMLFormElement>) {
    submit.preventDefault();
    const form = submit.currentTarget;
    if (!venueSpaceId) {
      setMissingVenue(true);
      venueSelect.current?.focus();
      return;
    }
    const values = new FormData(form);
    const nextErrors: FieldErrors = {};
    const instants: Partial<Record<DateField, string>> = {};
    for (const field of dateFields) {
      const result = resolvePerformanceDateTime(
        dates[field],
        timezone,
        performance?.timezone === timezone ? performance[field] : undefined,
      );
      if (!result.ok) nextErrors[field] = t(`performances:dateTime_${result.reason}`);
      else if (result.instant) instants[field] = result.instant;
      else if (field !== 'doorsOpenAt')
        nextErrors[field] = t('performances:scheduleDateTimeRequired');
    }
    const { startsAt, endsAt, doorsOpenAt, saleStartAt, saleEndAt } = instants;
    if (startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt))
      nextErrors.endsAt = t('performances:scheduleEndAfterStart');
    if (startsAt && doorsOpenAt && Date.parse(doorsOpenAt) > Date.parse(startsAt))
      nextErrors.doorsOpenAt = t('performances:scheduleDoorsBeforeStart');
    if (saleStartAt && saleEndAt && Date.parse(saleStartAt) >= Date.parse(saleEndAt))
      nextErrors.saleEndAt = t('performances:scheduleSaleEndAfterOpening');
    if (startsAt && saleEndAt && Date.parse(saleEndAt) > Date.parse(startsAt))
      nextErrors.saleEndAt = t('performances:scheduleSaleEndBeforeShow');
    setFieldErrors(nextErrors);
    const firstError = dateFields.find((field) => nextErrors[field]);
    if (firstError) {
      form.querySelector<HTMLInputElement>(`input[name="${firstError}"]`)?.focus();
      return;
    }
    if (!startsAt || !endsAt || !saleStartAt || !saleEndAt || !venueSpaceId || addingVenue) return;
    setLoading(true);
    setError('');
    setConflict(false);
    try {
      const body = {
        venueSpaceId,
        startsAt,
        endsAt,
        doorsOpenAt: doorsOpenAt ?? null,
        timezone,
        saleStartAt,
        saleEndAt,
        maxPerAccount: Number(values.get('maxPerAccount')),
        publicVisible: values.get('publicVisible') === 'on',
      };
      const saved = performance
        ? await updatePerformanceSchedule(performance.id, performance.draftVersion, body)
        : await createPerformance(eventId, body);
      await onSave(saved);
    } catch (failure) {
      setConflict(failure instanceof ApiClientError && failure.status === 409);
      setError(failure instanceof Error ? failure.message : t('performances:saveFailed'));
    } finally {
      setLoading(false);
    }
  }

  function reuseVenue() {
    if (!reuseFrom) return;
    setTimezone(reuseFrom.timezone);
    setVenueSpaceId(reuseFrom.venueSpaceId);
    setMissingVenue(false);
    setMaxPerAccount(String(reuseFrom.maxPerAccount));
    setReusedVenue(true);
    onDirtyChange(true);
  }

  function setShowRelative(field: DateField, minutes: number) {
    const start = resolvePerformanceDateTime(
      dates.startsAt,
      timezone,
      performance?.timezone === timezone ? performance.startsAt : undefined,
    );
    if (!start.ok || !start.instant) {
      setShortcutError(t('performances:setupChooseStartFirst'));
      return;
    }
    setTime(field, new Date(Date.parse(start.instant) + minutes * 60_000).toISOString());
  }

  function setTime(field: DateField, instant: string) {
    const value = toPerformanceLocalDateTime(instant, timezone);
    const resolved = resolvePerformanceDateTime(value, timezone);
    if (!resolved.ok) {
      setShortcutError(t(`performances:dateTime_${resolved.reason}`));
      return;
    }
    setDates((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setShortcutError('');
    onDirtyChange(true);
  }

  /** Fills doors, end and sale end from a new start unless the organizer already edited them. */
  function withDefaults(current: Dates, start: string): Dates {
    const resolved = resolvePerformanceDateTime(start, timezone);
    // The start always follows the field; the dependent times are only filled for a new performance.
    if (performance || !resolved.ok || !resolved.instant) return { ...current, startsAt: start };
    const base = Date.parse(resolved.instant);
    const at = (minutes: number) =>
      toPerformanceLocalDateTime(new Date(base + minutes * 60_000).toISOString(), timezone);
    const next = { ...current, startsAt: start };
    if (!touched.current.has('doorsOpenAt')) next.doorsOpenAt = at(-30);
    if (!touched.current.has('endsAt')) next.endsAt = at(120);
    if (!touched.current.has('saleEndAt')) next.saleEndAt = at(0);
    return next;
  }

  function timeField(name: DateField, label: string) {
    return (
      <PerformanceDateTimeField
        name={name}
        label={label}
        value={dates[name]}
        error={fieldErrors[name]}
        timeZone={timezone}
        required={name !== 'doorsOpenAt'}
        onChange={(value) => {
          if (name === 'startsAt') setDates((current) => withDefaults(current, value));
          else {
            touched.current.add(name);
            setDates((current) => ({ ...current, [name]: value }));
          }
          setFieldErrors((current) => ({ ...current, [name]: undefined }));
          setShortcutError('');
        }}
      />
    );
  }

  const summary =
    error ||
    shortcutError ||
    (Object.values(fieldErrors).some(Boolean) ? t('performances:scheduleFixTimes') : '');
  return (
    <div className="schedule-step">
      {reuseFrom && !performance && (
        <Callout
          tone="info"
          title={t(
            reusedVenue ? 'performances:setupReusedVenue' : 'performances:setupReuseVenueHelp',
          )}
          actions={
            !reusedVenue && (
              <Button
                disabled={!venues || busy || Object.values(dates).some(Boolean)}
                onClick={reuseVenue}
              >
                {t('performances:setupReuseVenue')}
              </Button>
            )
          }
        />
      )}
      {venueLoadError && (
        <Callout
          tone="danger"
          role="alert"
          title={venueLoadError}
          actions={<Button onClick={onRetryVenues}>{t('performances:refresh')}</Button>}
        />
      )}
      {summary && <Callout tone="danger" role="alert" title={summary} />}
      <form
        id={venueFormId}
        ref={venueForm}
        hidden={!addingVenue}
        onSubmit={(submit) => void saveVenue(submit)}
        onChange={() => onDirtyChange(true)}
      >
        <Card title={t('performances:addVenue')}>
          <fieldset className="performance-form schedule-fieldset" disabled={busy || !addingVenue}>
            <Field label={t('performances:venueName')}>
              <TextInput name="venueName" required maxLength={500} />
            </Field>
            <Field label={t('performances:spaceName')}>
              <TextInput name="spaceName" required maxLength={200} />
            </Field>
            <div className="performance-wide">
              <Field label={t('performances:venueAddress')}>
                <TextInput name="address" required maxLength={1000} />
              </Field>
            </div>
            {venueError && (
              <p className="performance-wide tb-field-error" role="alert">
                {venueError}
              </p>
            )}
            <div className="performance-wide performance-flow-actions">
              <Button
                onClick={() => {
                  venueForm.current?.reset();
                  setAddingVenue(false);
                  setVenueError('');
                  venueToggle.current?.focus();
                }}
              >
                {t('performances:cancel')}
              </Button>
              <Button type="submit" variant="primary">
                {t(busy ? 'savingChanges' : 'saveVenue')}
              </Button>
            </div>
          </fieldset>
        </Card>
      </form>
      <form
        className="performance-schedule-form"
        onSubmit={(submit) => void saveSchedule(submit)}
        onChange={() => onDirtyChange(true)}
      >
        <fieldset className="schedule-fieldset" disabled={busy}>
          <Card title={t('performances:venueHeading')}>
            <div className="schedule-venue-row">
              <div className="schedule-venue-select">
                <span className="tb-field-label">{t('performances:scheduleVenueSpace')}</span>
                <WorkspaceSelect
                  ref={venueSelect}
                  label={t('performances:scheduleVenueSpace')}
                  value={venueSpaceId}
                  disabled={addingVenue}
                  required
                  invalid={missingVenue}
                  describedBy={missingVenue ? 'schedule-venue-error' : undefined}
                  placeholder={t(venues ? 'chooseVenue' : 'loading')}
                  onChange={(value) => {
                    setVenueSpaceId(value);
                    // A new performance takes the default time zone of its venue until the zone is chosen.
                    const zone = venues?.find((venue) =>
                      venue.spaces.some((space) => space.id === value),
                    )?.timezone;
                    if (zone && !zoneChosen && !performance) setTimezone(zone);
                    setMissingVenue(false);
                    setReusedVenue(false);
                    onDirtyChange(true);
                  }}
                  options={[
                    ...(performance &&
                    !venues?.some((venue) =>
                      venue.spaces.some((space) => space.id === performance.venueSpaceId),
                    )
                      ? [
                          {
                            value: performance.venueSpaceId,
                            label: `${performance.venueName} · ${performance.spaceName}`,
                          },
                        ]
                      : []),
                    ...(venues ?? []).flatMap((venue) =>
                      venue.spaces.map((space) => ({
                        value: space.id,
                        label: `${venue.name} · ${space.name}`,
                      })),
                    ),
                  ]}
                />
                {missingVenue && (
                  <small className="tb-field-error" id="schedule-venue-error">
                    {t('performances:chooseVenue')}
                  </small>
                )}
              </div>
              <Button
                disabled={!venues || addingVenue}
                aria-expanded={addingVenue}
                aria-controls={venueFormId}
                ref={venueToggle}
                icon={<Plus size={17} aria-hidden />}
                onClick={() => {
                  setVenueError('');
                  setAddingVenue(true);
                }}
              >
                {t('performances:addVenue')}
              </Button>
            </div>
          </Card>
          <Card title={t('performances:timezone')}>
            <div className="performance-zone">
              <span>{t('scheduling:zoneLabel', { zone: timezone.replace(/_/g, ' ') })}</span>
              <Button
                aria-expanded={changingZone}
                onClick={() => setChangingZone((current) => !current)}
              >
                {t('scheduling:changeZone')}
              </Button>
            </div>
            {changingZone && (
              <PerformanceTimeZoneField
                label={t('performances:timezone')}
                value={timezone}
                onChange={(value) => {
                  setTimezone(value);
                  setZoneChosen(true);
                  setFieldErrors({});
                  onDirtyChange(true);
                  setReusedVenue(false);
                  setShortcutError('');
                }}
              />
            )}
          </Card>
          <Card title={t('performances:doorsAndShowTimes')}>
            <div className="schedule-grid">
              {timeField('startsAt', t('performances:scheduleStart'))}
              <div className="performance-field-chips">
                {timeField('endsAt', t('performances:scheduleEnd'))}
                <button
                  type="button"
                  disabled={!dates.startsAt}
                  className="chip-button"
                  onClick={() => setShowRelative('endsAt', 120)}
                >
                  {t('performances:setupDurationTwoHours')}
                </button>
              </div>
              <div className="performance-field-chips">
                {timeField('doorsOpenAt', t('performances:doorsOptional'))}
                <button
                  type="button"
                  disabled={!dates.startsAt}
                  className="chip-button"
                  onClick={() => setShowRelative('doorsOpenAt', -30)}
                >
                  {t('performances:setupDoorsThirtyMinutes')}
                </button>
              </div>
            </div>
          </Card>
          <Card title={t('performances:saleWindowAndLimits')}>
            <div className="schedule-grid">
              <div className="performance-field-chips">
                {timeField('saleStartAt', t('performances:saleStartAt'))}
                {!performance && (
                  <button
                    type="button"
                    className="chip-button"
                    onClick={() =>
                      setTime(
                        'saleStartAt',
                        new Date(Math.floor(Date.now() / 60_000) * 60_000).toISOString(),
                      )
                    }
                  >
                    {t('performances:setupOpenNow')}
                  </button>
                )}
              </div>
              <div className="performance-field-chips">
                {timeField('saleEndAt', t('performances:saleEndAt'))}
                <button
                  type="button"
                  disabled={!dates.startsAt}
                  className="chip-button"
                  onClick={() => setShowRelative('saleEndAt', 0)}
                >
                  {t('performances:setupCloseAtShow')}
                </button>
              </div>
              <Field label={t('performances:maxPerAccount')}>
                <TextInput
                  name="maxPerAccount"
                  type="number"
                  value={maxPerAccount}
                  onChange={(change) => setMaxPerAccount(change.currentTarget.value)}
                  min={1}
                  max={100}
                  required
                />
              </Field>
            </div>
            <label className="performance-inline schedule-public">
              <input
                type="checkbox"
                name="publicVisible"
                defaultChecked={performance?.publicVisible ?? true}
              />
              {t('performances:publicListingAfterPublish')}
            </label>
            {performance && (
              <p className="performance-flow-help">{t('performances:scheduleChangeOffersHelp')}</p>
            )}
          </Card>
        </fieldset>
        <div className="performance-flow-actions schedule-actions">
          {conflict && <Button onClick={onReload}>{t('performances:reloadDraft')}</Button>}
          <Button
            type="submit"
            variant="primary"
            iconEnd={<ArrowRight size={17} aria-hidden />}
            disabled={busy || addingVenue || (!venues && !performance)}
          >
            {t(busy ? 'savingChanges' : 'saveAndContinue')}
          </Button>
        </div>
      </form>
    </div>
  );
}
