import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { BarChart3, CalendarClock, Copy, Eye, Plus, Trash2 } from 'lucide-react';
import {
  deleteDraftEvent,
  deleteDraftPerformance,
  getManagedEvent,
  listVenues,
  type ManagedEvent,
  type ManagedPerformance,
  type Venue,
} from '../../api/performanceManagement';
import { AddDatesDialog } from './scheduling/AddDatesDialog';
import { ApplyPricingDialog } from './scheduling/ApplyPricingDialog';
import { DuplicateDialog } from './scheduling/DuplicateDialog';
import { PerformanceSalesPanel } from './scheduling/PerformanceSalesPanel';
import { VenueLibraryDialog } from './scheduling/VenueLibraryDialog';
import { useToast } from '../../components/feedback/toast-context';
import { performanceTime } from '../../features/performance/format';
import { performanceStatusKey, performanceStatusTone } from './performanceSetup';
import { eventBadges } from './eventWorkspaceStatus';
import { reportReturnPath } from '../../features/operations/reportReturn';
import {
  GrantAccessState,
  RequireOrganizationGrant,
  useOrganization,
} from '../../features/organizations/OrganizationProvider';
import {
  Badge,
  Button,
  ButtonLink,
  Callout,
  ConfirmDialog,
  LifecycleBadge,
  Menu,
  Page,
  PageHeader,
  SalesBadge,
  Stepper,
  Thumbnail,
} from '../../components/ui';
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard';
import { EventDetailsStep } from './EventDetailsStep';
import { LegacyConcertSummary } from './LegacyConcertSummary';
import { PerformanceGuests } from './PerformanceGuests';
import { PerformanceScheduleForm } from './PerformanceScheduleForm';
import { PerformanceWorkspace } from './PerformanceWorkspace';
import { syncSaleWindows } from './performanceSaleWindow';
import './PerformanceWorkspace.css';
import './PerformanceOrganizer.css';

const listPath = '/organizer/events';
const manageEventPath = (id: string) => listPath + '/' + encodeURIComponent(id);
const steps = ['event', 'schedule', 'tickets', 'review', 'guests'] as const;
type Step = (typeof steps)[number];
const stepLabels: Record<Step, string> = {
  event: 'performances:step_event',
  schedule: 'performances:step_schedule',
  tickets: 'performances:step_tickets',
  review: 'performances:step_review',
  guests: 'event-content:stepGuests',
};

export function PerformanceEventAccess({ children }: { children: ReactNode }) {
  const organization = useOrganization();
  return (
    <RequireOrganizationGrant grant="EVENTS" fallback={<PerformanceEventAccessHelp />}>
      <Fragment key={organization?.selected?.id}>{children}</Fragment>
    </RequireOrganizationGrant>
  );
}

function PerformanceEventAccessHelp() {
  const { t } = useTranslation();
  return (
    <GrantAccessState
      grants={['EVENTS']}
      title={t('performances:organizationEventAccessRequired')}
      description={t('performances:organizationEventAccessHelp')}
      switchTo="/organizer/events"
    />
  );
}

export function NewPerformanceEventPage() {
  const { t } = useTranslation('performances');
  const navigate = useNavigate();
  const [dirty, setDirty] = useState(false);
  const { dialog, skipGuard } = useUnsavedChangesGuard(dirty, {
    description: t('performances:leaveUnsavedStep'),
  });

  return (
    <Page>
      <PageHeader
        back={{ to: listPath, label: t('performances:eventList') }}
        title={t('performances:createConcert')}
        description={t('performances:createConcertDescription')}
      />
      <Stepper
        label={t('performances:creationProgress')}
        current={0}
        steps={steps.map((entry) => ({ key: entry, label: t(stepLabels[entry]) }))}
      />
      <div className="performance-admin performance-flow">
        <EventDetailsStep
          released={false}
          onDirtyChange={setDirty}
          onBusyChange={() => undefined}
          onEventChange={() => undefined}
          onCreated={(created) => {
            skipGuard();
            navigate(manageEventPath(created.id), { replace: true });
          }}
        />
      </div>
      {dialog}
    </Page>
  );
}

export function PerformanceEventPage() {
  const { eventId } = useParams();
  return eventId ? <EventWorkspace key={eventId} id={eventId} /> : null;
}

function EventWorkspace({ id }: { id: string }) {
  const { t } = useTranslation('performances');
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const [deleting, setDeleting] = useState<'performance' | 'event' | null>(null);
  const [schedulingDialog, setSchedulingDialog] = useState<
    'add' | 'duplicate' | 'apply' | 'venues' | null
  >(null);
  const [event, setEvent] = useState<ManagedEvent | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = searchParams.get('show');
  const stepValue = searchParams.get('step');
  const step = steps.find((entry) => entry === stepValue);
  const [newSchedule, setNewSchedule] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [venueLoadError, setVenueLoadError] = useState('');
  const [venueRetry, setVenueRetry] = useState(0);
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const { dialog: leaveDialog, skipGuard } = useUnsavedChangesGuard(dirty, {
    description: t('performances:leaveUnsavedStep'),
    // Back/Forward between steps discards the edits like a stepper click does.
    guardHistorySearch: true,
    onLeave: () => {
      setDirty(false);
      setRevision((current) => current + 1);
    },
  });
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getManagedEvent(id, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setEvent(result);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [id, retry]);

  useEffect(() => {
    const controller = new AbortController();
    listVenues(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setVenues(result);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setVenueLoadError(failure.message);
      });
    return () => controller.abort();
  }, [venueRetry]);

  const selected =
    event?.performances.find((entry) => entry.id === selectedId) ?? event?.performances[0];
  const active = newSchedule ? undefined : selected;
  const isDraft = active?.status === 'DRAFT' && !active.legacyConcertId;
  const legacyConcert = Boolean(active?.legacyConcertId);
  const allDrafts = event?.performances.every(
    (entry) => entry.status === 'DRAFT' && !entry.legacyConcertId,
  );
  const applyTargets = (event?.performances ?? []).filter(
    (entry) => entry.id !== active?.id && entry.status === 'DRAFT' && !entry.legacyConcertId,
  );
  const released = Boolean(event?.performances.some((entry) => entry.status !== 'DRAFT'));
  const requestedStep = step ?? (active ? 'tickets' : 'schedule');
  let activeStep = requestedStep;
  if (active && requestedStep === 'schedule' && !isDraft) activeStep = 'tickets';
  if (
    !active &&
    (requestedStep === 'tickets' || requestedStep === 'review' || requestedStep === 'guests')
  )
    activeStep = 'schedule';

  useEffect(() => {
    if (!step) return;
    stageHeading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [step, selectedId, newSchedule]);

  /** Runs an in-page action now, or after the organizer confirms leaving unsaved changes. */
  const guard = useCallback(
    (action: () => void) => {
      if (busy) return;
      if (dirty) setPendingLeave(() => action);
      else action();
    },
    [busy, dirty],
  );

  const queryForStep = useCallback(
    (next: Step, show?: string) => {
      const query = new URLSearchParams(searchParams);
      query.set('step', next);
      if (show) query.set('show', show);
      return query;
    },
    [searchParams],
  );
  const setStep = useCallback(
    (next: Step, show?: string, replace = false) => {
      setSearchParams(queryForStep(next, show), {
        replace,
        preventScrollReset: true,
        state: location.state,
      });
    },
    [location.state, queryForStep, setSearchParams],
  );

  function reloadWorkspace() {
    setDirty(false);
    setError('');
    setEvent(null);
    setRetry((current) => current + 1);
  }

  function switchSchedule(next: string) {
    setDirty(false);
    setRevision((current) => current + 1);
    setNewSchedule(false);
    setStep('tickets', next);
  }

  function goTo(next: Step) {
    if (next === activeStep) return;
    if (dirty) setRevision((current) => current + 1);
    setDirty(false);
    setStep(next);
  }

  async function openTickets(performance: ManagedPerformance) {
    const previous = event?.performances.find((entry) => entry.id === performance.id);
    if (previous && performance.status === 'DRAFT') {
      // Ticket types that followed the sale window move with it; the review then has nothing to flag.
      // The schedule form stays busy until this finishes, so the step cannot be submitted twice.
      try {
        const changed = await syncSaleWindows(performance.id, previous, performance);
        if (changed.length > 0)
          toast.success(t('performances:saleWindowSynced', { names: changed.join(', ') }));
      } catch {
        toast.error(t('performances:saleWindowSyncFailed'));
      }
    }
    setNewSchedule(false);
    setDirty(false);
    setStep('tickets', performance.id, true);
    setEvent((previous) => {
      if (!previous) return null;
      const entries = previous.performances;
      return {
        ...previous,
        performances: entries.some((entry) => entry.id === performance.id)
          ? entries.map((entry) => (entry.id === performance.id ? performance : entry))
          : [...entries, performance],
      };
    });
  }

  /** Reloads the event after dates were added or copied and opens the first new date. */
  function afterDatesChanged(message: string, show?: string) {
    setSchedulingDialog(null);
    setDirty(false);
    toast.success(message);
    setEvent(null);
    setRetry((current) => current + 1);
    if (show) setStep('tickets', show);
  }

  function updatePerformance(performance: ManagedPerformance) {
    setEvent(
      (previous) =>
        previous && {
          ...previous,
          performances: previous.performances.map((entry) =>
            entry.id === performance.id ? performance : entry,
          ),
        },
    );
  }

  const completed = (entry: Step) =>
    entry === 'event' ||
    (entry === 'schedule' && Boolean(active)) ||
    (entry === 'tickets' && (activeStep === 'review' || Boolean(active && !isDraft)));
  function canOpen(entry: Step) {
    switch (entry) {
      case 'event':
        return true;
      case 'schedule':
        return !active || Boolean(isDraft);
      case 'tickets':
      case 'guests':
        return Boolean(active);
      case 'review':
        return Boolean(active && !isDraft && !active.legacyConcertId);
    }
  }
  async function confirmDelete() {
    if (!event || !deleting) return;
    setBusy(true);
    try {
      if (deleting === 'event') {
        await deleteDraftEvent(id, event.draftVersion);
        setDirty(false);
        skipGuard();
        toast.success(t('event-content:eventDeleted', { title: event.title }));
        navigate(listPath, { replace: true });
        return;
      }
      if (!active) return;
      await deleteDraftPerformance(active.id, active.draftVersion);
      toast.success(t('event-content:draftDeleted'));
      setDeleting(null);
      setDirty(false);
      const query = new URLSearchParams(searchParams);
      query.delete('show');
      query.set('step', 'tickets');
      setSearchParams(query, { replace: true, state: location.state });
      setEvent(null);
      setRetry((current) => current + 1);
    } catch (failure) {
      setDeleting(null);
      toast.error(failure instanceof Error ? failure.message : t('performances:saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  const reportParameters = new URLSearchParams(location.search);
  reportParameters.delete('returnTo');
  const reportQuery = new URLSearchParams({
    returnTo: location.pathname + (reportParameters.size ? '?' + reportParameters : ''),
    eventId: id,
    ...(active ? { performanceId: active.id } : {}),
  });
  const directory = location.state?.directorySearch;
  const reportBack = reportReturnPath(searchParams.get('returnTo'), 'organizer');
  const back =
    reportBack ??
    (typeof directory === 'string' && directory ? listPath + '?' + directory : listPath);
  const backLink = {
    to: back,
    label: t(reportBack ? 'shared:operationsReports' : 'performances:eventList'),
  };
  const badges = event ? eventBadges(event.performances) : null;
  const header = (
    <div className="event-frame-header">
      {!event ? (
        <PageHeader back={backLink} title={t('performances:eventWorkspaceTitle')} />
      ) : legacyConcert ? (
        <PageHeader
          variant="entity"
          back={backLink}
          media={<Thumbnail src={event.posterUrl} alt="" fallback={event.title} size="lg" />}
          title={event.title}
          badges={<Badge>{t('event-content:legacyBadge')}</Badge>}
        />
      ) : (
        <PageHeader
          variant="entity"
          back={backLink}
          media={<Thumbnail src={event.posterUrl} alt="" fallback={event.title} size="lg" />}
          title={event.title}
          badges={
            badges && (
              <>
                <LifecycleBadge status={badges.lifecycle} />
                <SalesBadge status={badges.sales} />
              </>
            )
          }
          meta={[
            t('performances:performanceCount', { count: event.performances.length }),
            active && !newSchedule ? performanceTime(active) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          actions={
            <>
              <ButtonLink
                to={manageEventPath(id) + '/preview' + (active ? '?performance=' + active.id : '')}
                icon={<Eye size={17} aria-hidden="true" />}
              >
                {t('event-content:preview')}
              </ButtonLink>
              <ButtonLink
                to={'/organizer/reports?' + reportQuery}
                icon={<BarChart3 size={17} aria-hidden="true" />}
              >
                {t('concert-directory:openReport')}
              </ButtonLink>
              {allDrafts && (
                <Menu
                  appearance="overflow"
                  label={t('performances:eventActions')}
                  disabled={busy}
                  items={[
                    {
                      value: 'delete',
                      label: t('event-content:deleteEvent'),
                      icon: <Trash2 size={17} aria-hidden="true" />,
                      destructive: true,
                    },
                  ]}
                  onSelect={() => setDeleting('event')}
                />
              )}
            </>
          }
        />
      )}
    </div>
  );

  return (
    <Page>
      <div className="performance-admin performance-flow">
        {header}
        {!event &&
          (error ? (
            <Callout
              tone="danger"
              role="alert"
              title={error}
              actions={
                <Button onClick={() => guard(reloadWorkspace)}>{t('performances:refresh')}</Button>
              }
            />
          ) : (
            <p role="status" className="performance-flow-help">
              {t('performances:loading')}
            </p>
          ))}
        {event && legacyConcert && active && (
          <LegacyConcertSummary eventId={id} performance={active} title={event.title} />
        )}
        {event && !legacyConcert && (
          <>
            {event.performances.length > 0 && (
              <section
                className="event-context-bar"
                aria-label={t('performances:workingPerformance')}
              >
                <div className="event-context-select">
                  <span className="event-context-label">
                    {t('performances:workingPerformance')}
                  </span>
                  <WorkspaceSelect
                    label={t('performances:workingPerformance')}
                    value={newSchedule ? '' : (active?.id ?? '')}
                    disabled={busy}
                    onChange={(next) => guard(() => switchSchedule(next))}
                    options={[
                      ...(newSchedule
                        ? [{ value: '', label: t('performances:newPerformance') }]
                        : []),
                      ...event.performances.map((entry) => ({
                        value: entry.id,
                        label: `${performanceTime(entry)} · ${entry.venueName} · ${t(performanceStatusKey(entry))}`,
                      })),
                    ]}
                  />
                  {active && !newSchedule && (
                    <Badge tone={performanceStatusTone(active)}>
                      {t(performanceStatusKey(active))}
                    </Badge>
                  )}
                </div>
                <div className="event-context-actions">
                  <Button
                    disabled={busy || newSchedule}
                    icon={<Plus size={17} aria-hidden="true" />}
                    onClick={() =>
                      guard(() => {
                        setDirty(false);
                        setRevision((current) => current + 1);
                        setNewSchedule(true);
                        setStep('schedule');
                      })
                    }
                  >
                    {t('performances:addPerformance')}
                  </Button>
                  <Menu
                    appearance="overflow"
                    label={t('performances:moreActions')}
                    disabled={busy}
                    items={[
                      {
                        value: 'add',
                        label: t('scheduling:addDates'),
                        icon: <CalendarClock size={17} aria-hidden="true" />,
                        disabled: !venues,
                      },
                      ...(active && !newSchedule
                        ? [
                            {
                              value: 'duplicate',
                              label: t('scheduling:duplicate'),
                              icon: <Copy size={17} aria-hidden="true" />,
                            },
                          ]
                        : []),
                      ...(active && !newSchedule && applyTargets.length > 0
                        ? [{ value: 'apply', label: t('scheduling:applyPricing') }]
                        : []),
                      { value: 'venues', label: t('scheduling:manageVenues'), disabled: !venues },
                      ...(isDraft && !newSchedule
                        ? [
                            {
                              value: 'delete',
                              label: t('event-content:deleteDraft'),
                              icon: <Trash2 size={17} aria-hidden="true" />,
                              destructive: true,
                            },
                          ]
                        : []),
                    ]}
                    onSelect={(value) => {
                      if (value === 'delete') setDeleting('performance');
                      else setSchedulingDialog(value as 'add' | 'duplicate' | 'apply' | 'venues');
                    }}
                  />
                </div>
              </section>
            )}
            <div className="event-stepper">
              <Stepper
                label={t('performances:creationProgress')}
                steps={steps.map((entry) => ({ key: entry, label: t(stepLabels[entry]) }))}
                current={steps.indexOf(activeStep)}
                isDone={(index) => completed(steps[index])}
                canSelect={(index) => canOpen(steps[index]) && !busy}
                onSelect={(index) => {
                  const next = steps[index];
                  guard(() => goTo(next));
                }}
              />
            </div>
            <h2
              id={activeStep === 'review' ? 'performance-review-heading' : undefined}
              className="performance-step-heading"
              ref={stageHeading}
              tabIndex={-1}
            >
              {t(stepLabels[activeStep])}
            </h2>
            {activeStep === 'event' && (
              <EventDetailsStep
                key={revision}
                event={event}
                released={released}
                onDirtyChange={setDirty}
                onBusyChange={setBusy}
                onReload={() => guard(reloadWorkspace)}
                onEventChange={(updated) =>
                  setEvent((previous) => previous && { ...previous, ...updated })
                }
                onSaved={(updated) => {
                  setEvent(updated);
                  setDirty(false);
                  setStep(active && !isDraft ? 'tickets' : 'schedule');
                }}
              />
            )}
            {activeStep === 'schedule' && (
              <PerformanceScheduleForm
                key={(active?.id ?? 'new') + revision}
                eventId={id}
                performance={active}
                reuseFrom={newSchedule ? selected : undefined}
                venues={venues}
                venueLoadError={venueLoadError}
                onRetryVenues={() => {
                  setVenueLoadError('');
                  setVenueRetry((current) => current + 1);
                }}
                onVenueCreated={(venue) => setVenues((current) => [...(current ?? []), venue])}
                onSave={openTickets}
                onDirtyChange={setDirty}
                onBusyChange={setBusy}
                onReload={() => guard(reloadWorkspace)}
              />
            )}
            {active && (activeStep === 'tickets' || activeStep === 'review') && (
              <PerformanceWorkspace
                key={active.id + revision}
                event={event}
                performance={active}
                stage={activeStep}
                venue={venues?.find((venue) =>
                  venue.spaces.some((space) => space.id === active.venueSpaceId),
                )}
                onUpdate={updatePerformance}
                onDirtyChange={setDirty}
                onBusyChange={setBusy}
                onReload={() => guard(reloadWorkspace)}
                onReview={() => {
                  setDirty(false);
                  setStep('review');
                }}
                onEditSchedule={isDraft ? () => guard(() => goTo('schedule')) : undefined}
                onEditEvent={() => guard(() => goTo('event'))}
                onEdit={() => setStep('tickets')}
              />
            )}
            {active && !isDraft && !legacyConcert && activeStep !== 'event' && (
              <PerformanceSalesPanel key={active.id + revision} performance={active} />
            )}
            {active && activeStep === 'guests' && (
              <PerformanceGuests
                key={active.id}
                performanceId={active.id}
                label={`${event.title} · ${performanceTime(active)}`}
                released={!isDraft}
                reviewPath={manageEventPath(id) + '?' + queryForStep('review', active.id)}
              />
            )}
            {schedulingDialog === 'add' && venues && (
              <AddDatesDialog
                eventId={id}
                performances={event.performances}
                venues={venues}
                defaultSource={active}
                onClose={() => setSchedulingDialog(null)}
                onDone={(created) =>
                  afterDatesChanged(
                    t('scheduling:datesAdded', { count: created.length }),
                    created[0]?.id,
                  )
                }
              />
            )}
            {schedulingDialog === 'duplicate' && active && (
              <DuplicateDialog
                performance={active}
                onClose={() => setSchedulingDialog(null)}
                onDone={(copy) => afterDatesChanged(t('scheduling:duplicated'), copy.id)}
              />
            )}
            {schedulingDialog === 'apply' && active && (
              <ApplyPricingDialog
                source={active}
                candidates={applyTargets}
                onClose={() => setSchedulingDialog(null)}
                onDone={(count) => afterDatesChanged(t('scheduling:pricingApplied', { count }))}
              />
            )}
            {schedulingDialog === 'venues' && venues && (
              <VenueLibraryDialog
                venues={venues}
                onClose={() => setSchedulingDialog(null)}
                onChange={(venue) =>
                  setVenues((current) =>
                    (current ?? []).some((entry) => entry.id === venue.id)
                      ? (current ?? []).map((entry) => (entry.id === venue.id ? venue : entry))
                      : [...(current ?? []), venue],
                  )
                }
              />
            )}
            {deleting && (
              <ConfirmDialog
                title={t(
                  deleting === 'event'
                    ? 'event-content:deleteEventTitle'
                    : 'event-content:deleteDraftTitle',
                )}
                description={
                  deleting === 'event'
                    ? t('event-content:deleteEventDescription', { title: event.title })
                    : t('event-content:deleteDraftDescription', {
                        title: event.title,
                        when: active ? performanceTime(active) : '',
                      })
                }
                confirmLabel={t(
                  deleting === 'event' ? 'event-content:deleteEvent' : 'event-content:deleteDraft',
                )}
                loading={busy}
                onClose={() => setDeleting(null)}
                onConfirm={() => void confirmDelete()}
              />
            )}
          </>
        )}
      </div>
      {pendingLeave && (
        <ConfirmDialog
          title={t('performances:leaveUnsavedTitle')}
          description={t('performances:leaveUnsavedStep')}
          confirmLabel={t('ui:unsaved_leave')}
          cancelLabel={t('ui:unsaved_stay')}
          onClose={() => setPendingLeave(null)}
          onConfirm={() => {
            const action = pendingLeave;
            setPendingLeave(null);
            setDirty(false);
            action();
          }}
        />
      )}
      {leaveDialog}
    </Page>
  );
}
