import { useEffect, useMemo, useRef, useState } from 'react';
import { saleOpeningInstant } from '../../features/performance/saleWindowPresets';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Map as MapIcon, Ticket } from 'lucide-react';
import {
  getPublication,
  getSaleDraft,
  publishPerformance,
  readLayoutDraft,
  saveSaleDraft,
  type LayoutDraft,
  type ManagedEvent,
  type ManagedPerformance,
  type Publication,
  type SaleDraft,
  type SaleOffer,
  type Venue,
} from '../../api/performanceManagement';
import { ApiClientError } from '../../api/client';
import { eventPath } from '../../api/performances';
import { performanceTime } from '../../features/performance/format';
import { currency, numberFormatter } from '../../data/formatters';
import { PerformanceCheckinPanel } from './PerformanceCheckinPanel';
import { PerformanceStaffPanel } from './PerformanceStaffPanel';
import { PerformanceLayoutEditor } from './PerformanceLayoutEditor';
import { TicketTabs } from './TicketTabs';
import { PerformanceSeatAssignments, type SeatAssignTarget } from './PerformanceSeatAssignments';
import { PerformanceSaleEditor } from './PerformanceSaleEditor';
import { PerformanceTicketSummary } from './PerformanceTicketSummary';
import { PerformanceTicketSetup } from './PerformanceTicketSetup';
import {
  canPriceSellingModel,
  getSaleSetup,
  sellingModelLabels,
  type SellingModel,
} from './performanceSetup';
import './PerformanceOrganizer.css';
import {
  checkPublishAt,
  formatPerformanceDateTime,
  resolvePerformanceDateTime,
  toPerformanceLocalDateTime,
} from './performanceDateTime';
import { PerformanceDateTimeField } from './PerformanceDateTimeField';
import {
  inspectSaleDraft,
  offerDateFields,
  type OfferDateField,
  type OfferDates,
} from './performanceSaleReview';
import { Button, Callout } from '../../components/ui';

const number = numberFormatter();

export function PerformanceWorkspace({
  event,
  performance,
  venue,
  stage,
  onUpdate,
  onReview,
  onEdit,
  onDirtyChange,
  onBusyChange,
  onEditSchedule,
  onEditEvent,
  onReload,
}: {
  event: ManagedEvent;
  performance: ManagedPerformance;
  venue?: Venue;
  stage: 'tickets' | 'review';
  onUpdate: (performance: ManagedPerformance) => void;
  onReview: () => void;
  onEdit: () => void;
  onReload: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onBusyChange?: (busy: boolean) => void;
  onEditSchedule?: () => void;
  onEditEvent?: () => void;
}) {
  const { t } = useTranslation('performances');
  const [draft, setDraft] = useState<LayoutDraft | null>(null);
  const [sale, setSale] = useState<SaleDraft | null>(null);
  const [publication, setPublication] = useState<Publication | null>(null);
  const [publishAt, setPublishAt] = useState('');
  const [releaseMode, setReleaseMode] = useState<'SCHEDULED' | 'ON_APPROVAL'>('SCHEDULED');
  const [layoutDirty, setLayoutDirty] = useState(false);
  const [layoutBusy, setLayoutBusy] = useState(false);
  const [saleDirty, setSaleDirty] = useState(false);
  const [selectedModel, setSelectedModel] = useState<SellingModel | null>(null);
  const [choosingModel, setChoosingModel] = useState(false);
  const [pane, setPane] = useState<'map' | 'pricing' | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapFocus, setMapFocus] = useState(false);
  const [ticketTab, setTicketTab] = useState<'types' | 'seats'>('types');
  const [assignTarget, setAssignTarget] = useState<SeatAssignTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [message, setMessage] = useState('');
  const [reload, setReload] = useState(0);
  const [editedDates, setEditedDates] = useState<OfferDates>({});
  const [dateErrors, setDateErrors] = useState<OfferDates>({});
  const workInProgress = useRef(false);
  const errorNotice = useRef<HTMLDivElement>(null);
  const paneHeading = useRef<HTMLHeadingElement>(null);
  const id = performance.id;
  const legacy = Boolean(performance.legacyConcertId);

  useEffect(() => {
    if (legacy) return;
    const controller = new AbortController();
    void Promise.all([
      readLayoutDraft(id, controller.signal),
      getSaleDraft(id, controller.signal),
      getPublication(id, controller.signal),
    ])
      .then(([currentLayout, currentSale, currentPublication]) => {
        if (controller.signal.aborted) return;
        setDraft(currentLayout);
        setSale(currentSale);
        setPublication(currentPublication);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [id, legacy, reload]);

  const status = publication?.status ?? performance.status;
  const immutable = status !== 'DRAFT';
  const canRevise = status === 'ON_SALE' && !publication?.review;
  const reviewStatus = publication?.review;
  const awaitingReview = reviewStatus?.state === 'SUBMITTED' || reviewStatus?.state === 'SCHEDULED';
  const pendingSync = Boolean(
    awaitingReview ||
    (publication &&
      immutable &&
      (!publication.ticketingAcknowledged || !publication.checkinAcknowledged)),
  );
  const layout = draft?.layout ?? null;
  const assignedSections = useMemo(
    () => layout?.sections.filter((section) => section.kind === 'ASSIGNED') ?? [],
    [layout],
  );
  const setup = useMemo(() => (sale ? getSaleSetup(layout, sale) : null), [layout, sale]);
  const model = selectedModel ?? setup?.model ?? null;
  const mapRequired = model !== null && model !== 'admission';
  const hasMap = Boolean(draft?.layout);
  const canPrice = Boolean(setup && canPriceSellingModel(model, hasMap, setup));
  const activePane = pane ?? (mapRequired && !canPrice ? 'map' : 'pricing');
  const mapFocused = stage === 'tickets' && activePane === 'map' && mapFocus;
  const useSetupPicker = !immutable && (choosingModel || !model);
  const saving = busy || layoutBusy;
  const dirty = layoutDirty || saleDirty;
  const saleDisabled = saving || layoutDirty;

  useEffect(() => {
    onDirtyChange?.(dirty);
    onBusyChange?.(saving);
  }, [dirty, onDirtyChange, onBusyChange, saving]);

  useEffect(() => {
    if (!pendingSync) return;
    const controller = new AbortController();
    let timer: number | undefined;
    async function refresh() {
      try {
        const result = await getPublication(id, controller.signal);
        if (!controller.signal.aborted) {
          setPublication(result);
          if (result.saleVersion !== publication?.saleVersion && result.status !== 'DRAFT')
            onReload();
        }
      } catch {
        // Retain the last known synchronization state and retry.
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 4000);
      }
    }
    timer = window.setTimeout(refresh, 3000);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [id, pendingSync, onReload, publication?.saleVersion]);

  function replaceSale(next: SaleDraft) {
    setSale(next);
    setSaleDirty(true);
    setError('');
    setMessage('');
  }

  function editOfferDate(offerId: string, field: OfferDateField, value: string) {
    setEditedDates((dates) => ({ ...dates, [offerId]: { ...dates[offerId], [field]: value } }));
    setDateErrors((errors) => {
      const fields = { ...errors[offerId], [field]: undefined };
      return { ...errors, [offerId]: Object.values(fields).some(Boolean) ? fields : undefined };
    });
    setSaleDirty(true);
    setError('');
    setMessage('');
  }

  function resetOfferDates(offer: SaleOffer) {
    if (!sale) return;
    setEditedDates((current) => ({ ...current, [offer.id]: undefined }));
    setDateErrors((current) => ({ ...current, [offer.id]: undefined }));
    replaceSale({
      ...sale,
      offers: sale.offers.map((entry) =>
        entry.id === offer.id
          ? {
              ...entry,
              saleStartAt: saleOpeningInstant(performance),
              saleEndAt: performance.saleEndAt,
            }
          : entry,
      ),
    });
  }

  function reportError(error: string) {
    setError(error);
    window.requestAnimationFrame(() => errorNotice.current?.focus());
  }

  async function run(operation: () => Promise<void>) {
    if (workInProgress.current) return;
    workInProgress.current = true;
    setBusy(true);
    setError('');
    setConflict(false);
    setMessage('');
    try {
      await operation();
    } catch (failure) {
      setConflict(failure instanceof ApiClientError && failure.status === 409);
      reportError(failure instanceof Error ? failure.message : t('performances:saveFailed'));
    } finally {
      workInProgress.current = false;
      setBusy(false);
    }
  }

  async function saveSale(review: boolean) {
    if (!sale || !draft || saleDisabled || (immutable && !canRevise)) return;
    if (!saleDirty) {
      if (review) onReview();
      return;
    }

    const errors: OfferDates = {};
    const starts = performance.saleStartAt
      ? Date.parse(performance.saleStartAt)
      : Number.NEGATIVE_INFINITY;
    const ends = Date.parse(performance.saleEndAt);
    const offers = sale.offers.map((offer) => {
      const edited = editedDates[offer.id];
      const updated = { ...offer };
      for (const field of offerDateFields) {
        const value = edited?.[field];
        if (value === undefined) continue;
        const resolved = resolvePerformanceDateTime(value, performance.timezone, offer[field]);
        if (resolved.ok && resolved.instant) updated[field] = resolved.instant;
        else {
          const key = resolved.ok ? 'scheduleDateTimeRequired' : 'dateTime_' + resolved.reason;
          errors[offer.id] = { ...errors[offer.id], [field]: t(key) };
        }
      }
      const open = Date.parse(updated.saleStartAt);
      const close = Date.parse(updated.saleEndAt);
      const windowError = t('performances:offerWindowOutsidePerformance');
      if (!errors[offer.id]?.saleStartAt && !(open >= starts)) {
        errors[offer.id] = { ...errors[offer.id], saleStartAt: windowError };
      }
      if (!errors[offer.id]?.saleEndAt && !(close <= ends && open < close)) {
        errors[offer.id] = { ...errors[offer.id], saleEndAt: windowError };
      }
      return updated;
    });
    setDateErrors(errors);
    setMessage('');
    if (Object.keys(errors).length) {
      reportError(
        Object.values(errors).flatMap((fields) => (fields ? Object.values(fields) : []))[0] ??
          t('performances:saveFailed'),
      );
      return;
    }

    const candidate = { ...sale, offers };
    const { saveIssue } = inspectSaleDraft(draft.layout, candidate, performance, Date.now());
    if (saveIssue) {
      reportError(t(saveIssue));
      return;
    }

    await run(async () => {
      const saved = await saveSaleDraft(id, candidate);
      setSale(saved);
      setSaleDirty(false);
      setEditedDates({});
      if (immutable) {
        // The server submits the revision as part of saving an already published show.
        setPublication({
          status,
          saleVersion: saved.version,
          ticketingAcknowledged: false,
          checkinAcknowledged: false,
          review: null,
        });
        onUpdate({ ...performance, status, saleVersion: saved.version });
        setMessage(t('performances:publicationSubmitted'));
      } else if (review) {
        onReview();
      } else {
        setMessage(t('performances:saved'));
      }
    });
  }

  function acceptLayout(next: LayoutDraft) {
    setDraft(next);
    if (immutable || !next.layout || !sale) return;
    const sections = new Map(next.layout.sections.map((section) => [section.id, section]));
    const groups = sale.groups.map((group) => {
      const section = group.sectionId ? sections.get(group.sectionId) : undefined;
      if (!section || section.kind !== group.kind) return group;
      if (group.kind === 'GA')
        return group.sectionLabel === section.label
          ? group
          : { ...group, sectionLabel: section.label };
      const previous = new Set(group.seats.map((seat) => seat.id));
      const seats = section.rows.flatMap((row) =>
        row.seats
          .filter((seat) => previous.has(seat.id))
          .map((seat) => ({
            id: seat.id,
            blocked: seat.blocked,
            rowLabel: row.label,
            seatLabel: seat.label,
          })),
      );
      const unchanged =
        group.sectionLabel === section.label &&
        group.seats.length === seats.length &&
        seats.every((seat, index) => {
          const current = group.seats[index];
          return (
            current.id === seat.id &&
            current.rowLabel === seat.rowLabel &&
            current.seatLabel === seat.seatLabel &&
            current.blocked === seat.blocked
          );
        });
      return unchanged
        ? group
        : {
            ...group,
            sectionLabel: section.label,
            seats,
            capacity: seats.filter((seat) => !seat.blocked).length,
          };
    });
    if (groups.some((group, index) => group !== sale.groups[index]))
      replaceSale({ ...sale, groups });
  }

  const configuredCapacity = sale?.groups.reduce((total, group) => total + group.capacity, 0) ?? 0;
  const review =
    stage === 'review' && sale && draft
      ? inspectSaleDraft(draft.layout, sale, performance, Date.now())
      : null;
  // Catalog refuses a release without a segment and a main genre, so say so before the organizer tries.
  const classified = Boolean(event.segment && event.primaryGenre);
  const ready = Boolean(
    review && !review.saveIssue && !review.publishIssues.length && !dirty && canPrice && classified,
  );

  async function publish() {
    if (!sale || !draft || !ready || immutable || stage !== 'review') return;
    const onApproval = releaseMode === 'ON_APPROVAL';
    if (!onApproval && !publishAt) return;
    const release = onApproval ? null : checkPublishAt(publishAt, performance, Date.now());
    if (release && !release.ok) return;
    await run(async () => {
      const scheduled = await publishPerformance(
        id,
        sale.version,
        draft.version,
        { event: event.draftVersion, schedule: performance.draftVersion },
        release?.ok ? release.instant : null,
      );
      setPublication(scheduled);
    });
  }

  function focusPane() {
    window.requestAnimationFrame(() => {
      paneHeading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
  }

  function showMapEditor() {
    setMapOpen(true);
    setMapFocus(true);
    setPane('map');
    focusPane();
  }

  function openPane(next: 'map' | 'pricing') {
    if (next === 'map' && (mapOpen || hasMap)) {
      showMapEditor();
      return;
    }
    setMapFocus(false);
    setPane(next);
    focusPane();
  }

  function closeMapEditor() {
    setMapFocus(false);
    focusPane();
  }

  function chooseModel(next: SellingModel) {
    setSelectedModel(next);
    setChoosingModel(false);
    setPane(setup && canPriceSellingModel(next, hasMap, setup) ? 'pricing' : 'map');
    focusPane();
  }

  return (
    <div className="performance-admin" data-map-focused={mapFocused}>
      {error && (
        <div tabIndex={-1} ref={errorNotice} className="performance-error-notice">
          <Callout tone="danger" role="alert" title={error} />
        </div>
      )}
      {error && conflict && (
        <div className="performance-options">
          <Button type="button" onClick={onReload}>
            {t('performances:reloadDraft')}
          </Button>
        </div>
      )}
      {message && <Callout tone="success" role="status" title={message} />}
      {!draft || !sale || !setup ? (
        error ? (
          <Button
            type="button"
            onClick={() => {
              setError('');
              setReload((current) => current + 1);
            }}
          >
            {t('performances:refresh')}
          </Button>
        ) : (
          <p role="status">{t('performances:loading')}</p>
        )
      ) : (
        <>
          <div hidden={stage !== 'tickets'}>
            {useSetupPicker ? (
              <PerformanceTicketSetup
                disabled={saving}
                hasLayout={hasMap}
                onChoose={chooseModel}
                onCancel={choosingModel ? () => setChoosingModel(false) : undefined}
              />
            ) : (
              <div className="performance-admin">
                <section
                  className="tb-card performance-ticket-path"
                  data-padding="md"
                  hidden={mapFocused}
                >
                  <div className="performance-ticket-path-heading">
                    <div>
                      <h3>{model ? t(sellingModelLabels[model]) : t('performances:saleConfig')}</h3>
                    </div>
                    {!immutable && (
                      <Button
                        type="button"
                        disabled={saving || dirty}
                        onClick={() => setChoosingModel(true)}
                      >
                        {t('performances:setupChangeModel')}
                      </Button>
                    )}
                  </div>
                  {(mapRequired || hasMap) && (
                    <div className="performance-ticket-tasks">
                      <button
                        type="button"
                        aria-current={activePane === 'map' ? 'step' : undefined}
                        disabled={saving}
                        onClick={() => openPane('map')}
                      >
                        {hasMap && canPrice && !layoutDirty ? (
                          <Check size={20} aria-hidden />
                        ) : (
                          <MapIcon size={20} aria-hidden />
                        )}
                        <span>
                          <strong>{t('performances:setupTaskMap')}</strong>
                          <small>
                            {layoutDirty
                              ? t('performances:setupUnsaved')
                              : hasMap && canPrice
                                ? t('performances:setupSectionCount', { count: setup.sectionCount })
                                : t('performances:setupMapNeeded')}
                          </small>
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-current={activePane === 'pricing' ? 'step' : undefined}
                        disabled={saving || layoutDirty || (!canPrice && !immutable)}
                        onClick={() => openPane('pricing')}
                      >
                        <Ticket size={20} aria-hidden />
                        <span>
                          <strong>{t('performances:setupTaskTickets')}</strong>
                          <small>
                            {saleDirty
                              ? t('performances:setupUnsaved')
                              : setup.unassignedSeats
                                ? t('performances:setupSeatsToPrice', {
                                    count: setup.unassignedSeats,
                                  })
                                : setup.activeOffers
                                  ? t('performances:setupOfferCount', { count: setup.activeOffers })
                                  : t('performances:setupTicketsNeeded')}
                          </small>
                        </span>
                      </button>
                    </div>
                  )}
                </section>
                <section hidden={activePane !== 'map'} className="performance-admin">
                  {mapFocused && (
                    <header className="performance-map-workbench">
                      <button
                        type="button"
                        className="performance-flow-back"
                        disabled={saving}
                        onClick={closeMapEditor}
                      >
                        <ArrowLeft size={17} aria-hidden />
                        {t('performances:setupBackFromMap')}
                      </button>
                      <div className="performance-ticket-path-heading">
                        <div>
                          <h1 ref={paneHeading} tabIndex={-1}>
                            {t('performances:setupTaskMap')}
                          </h1>
                          <p>
                            {event.title} · {performanceTime(performance)}
                          </p>
                        </div>
                        <div className="performance-options">
                          {!immutable && hasMap && !canPrice && !layoutDirty && (
                            <Button
                              type="button"
                              disabled={saving || dirty}
                              onClick={() => {
                                setMapFocus(false);
                                setChoosingModel(true);
                              }}
                            >
                              {t('performances:setupChangeModel')}
                            </Button>
                          )}
                          {canPrice && !layoutDirty && !immutable && (
                            <Button
                              type="button"
                              disabled={saving}
                              onClick={() => openPane('pricing')}
                              variant="primary"
                              iconEnd={<ArrowRight size={17} aria-hidden />}
                            >
                              {t('performances:setupContinueTickets')}
                            </Button>
                          )}
                        </div>
                      </div>
                      {hasMap && !canPrice && !layoutDirty && (
                        <Callout tone="info" title={t('performances:setupMapMismatchHelp')} />
                      )}
                    </header>
                  )}
                  <div
                    className="tb-card performance-ticket-pane"
                    data-padding="md"
                    hidden={mapFocused}
                  >
                    <div className="performance-ticket-path-heading">
                      <div>
                        <h3
                          ref={activePane === 'map' && !mapFocused ? paneHeading : undefined}
                          tabIndex={-1}
                        >
                          {t('performances:setupTaskMap')}
                        </h3>
                        <p>
                          {t(
                            model === 'zones'
                              ? 'performances:setupZoneMapHelp'
                              : model === 'reserved'
                                ? 'performances:setupSeatMapHelp'
                                : 'performances:setupMixedMapHelp',
                          )}
                        </p>
                      </div>
                      <Button type="button" disabled={saving} onClick={showMapEditor}>
                        {t(
                          hasMap || mapOpen
                            ? 'performances:setupOpenMap'
                            : 'performances:addSeatingMap',
                        )}
                      </Button>
                      {(canPrice || layoutDirty) && (
                        <Button
                          type="button"
                          disabled={saving || layoutDirty || !canPrice}
                          onClick={() => openPane('pricing')}
                          variant="primary"
                          iconEnd={<ArrowRight size={17} aria-hidden />}
                        >
                          {t('performances:setupContinueTickets')}
                        </Button>
                      )}
                    </div>
                    {layoutDirty && (
                      <Callout tone="info" title={t('performances:saveLayoutBeforeSale')} />
                    )}
                    {!immutable && hasMap && !layoutDirty && !canPrice && (
                      <Callout
                        tone="info"
                        role="status"
                        title={t('performances:setupMapMismatchHelp')}
                      />
                    )}
                  </div>
                  {mapOpen && (
                    <div hidden={!mapFocused}>
                      <PerformanceLayoutEditor
                        performance={performance}
                        venue={venue}
                        saved={draft}
                        onSave={acceptLayout}
                        onDirtyChange={setLayoutDirty}
                        onBusyChange={setLayoutBusy}
                        readOnly={immutable || busy}
                        preferredZone={model === 'reserved' ? 'ASSIGNED' : 'GA'}
                        onUseAdmission={hasMap ? undefined : () => chooseModel('admission')}
                      />
                    </div>
                  )}
                </section>
                <section
                  hidden={activePane !== 'pricing'}
                  className="tb-card performance-ticket-pane"
                  data-padding="md"
                  aria-label={t('performances:saleConfig')}
                >
                  <h3
                    className="ticket-pane-title"
                    ref={activePane === 'pricing' ? paneHeading : undefined}
                    tabIndex={-1}
                  >
                    {t('performances:setupTaskTickets')}
                  </h3>
                  <PerformanceTicketSummary
                    model={model}
                    sale={sale}
                    layout={draft.layout}
                    disabled={saving}
                    onOpenMap={hasMap || mapRequired ? () => openPane('map') : undefined}
                  />
                  {immutable && (
                    <Callout tone="info" title={t('performances:layoutLockedAfterPublication')} />
                  )}
                  {layoutDirty && (
                    <Callout
                      tone="info"
                      role="status"
                      title={t('performances:saveLayoutBeforeSale')}
                    />
                  )}
                  {setup.orphanedPools > 0 && (
                    <Callout tone="warning" title={t('performances:setupRepairTickets')} />
                  )}
                  {setup.unassignedSeats > 0 && (
                    <Callout
                      tone="info"
                      title={t('performances:setupSeatsToPrice', { count: setup.unassignedSeats })}
                    />
                  )}
                  {assignedSections.length > 0 && (
                    <TicketTabs
                      label={t('performances:setupTaskTickets')}
                      active={ticketTab}
                      onChange={setTicketTab}
                      unassignedSeats={setup.unassignedSeats}
                    />
                  )}
                  <div
                    role={assignedSections.length > 0 ? 'tabpanel' : undefined}
                    id="ticket-panel-types"
                    aria-labelledby={assignedSections.length > 0 ? 'ticket-tab-types' : undefined}
                    hidden={ticketTab !== 'types' && assignedSections.length > 0}
                  >
                    <PerformanceSaleEditor
                      sale={sale}
                      setSale={replaceSale}
                      layout={draft.layout}
                      performance={performance}
                      immutable={immutable}
                      disabled={saleDisabled || (immutable && !canRevise)}
                      editedDates={editedDates}
                      dateErrors={dateErrors}
                      onDateChange={editOfferDate}
                      onResetDates={resetOfferDates}
                      onAssignSeats={
                        assignedSections.length > 0
                          ? (target) => {
                              setAssignTarget(target ? { ...target } : null);
                              setTicketTab('seats');
                            }
                          : undefined
                      }
                    />
                  </div>
                  {assignedSections.length > 0 && (
                    <div
                      role="tabpanel"
                      id="ticket-panel-seats"
                      aria-labelledby="ticket-tab-seats"
                      hidden={ticketTab !== 'seats'}
                    >
                      <PerformanceSeatAssignments
                        sections={assignedSections}
                        sale={sale}
                        setSale={replaceSale}
                        readOnly={immutable || saleDisabled}
                        onAddTicketType={() => setTicketTab('types')}
                        target={assignTarget}
                      />
                    </div>
                  )}
                  <div className="performance-flow-actions">
                    {!immutable ? (
                      <>
                        <Button
                          type="button"
                          disabled={saleDisabled || !saleDirty}
                          onClick={() => void saveSale(false)}
                        >
                          {t('performances:saveSale')}
                        </Button>
                        <Button
                          type="button"
                          disabled={saleDisabled}
                          onClick={() => void saveSale(true)}
                          variant="primary"
                          iconEnd={<ArrowRight size={17} aria-hidden />}
                        >
                          {t('performances:saveAndReview')}
                        </Button>
                      </>
                    ) : (
                      canRevise && (
                        <Button
                          type="button"
                          disabled={saleDisabled || !saleDirty}
                          onClick={() => void saveSale(false)}
                          variant="primary"
                        >
                          {t('performances:publishRevision')}
                        </Button>
                      )
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>
          {venue?.capacityHint != null && configuredCapacity > venue.capacityHint && (
            <Callout
              tone="warning"
              role="status"
              title={t('scheduling:capacityWarning', {
                configured: number.format(configuredCapacity),
                hint: number.format(venue.capacityHint),
              })}
            />
          )}
          {stage === 'review' && review && (
            <ReviewPerformance
              event={event}
              performance={performance}
              layout={draft.layout}
              sale={sale}
              model={setup.model}
              issues={[
                ...(review.saveIssue ? [review.saveIssue] : []),
                ...review.publishIssues,
                ...(classified ? [] : ['classificationMissingIssue']),
              ]}
              onEditEvent={classified ? undefined : onEditEvent}
              immutable={immutable}
              disabled={saving}
              ready={ready}
              dirty={dirty}
              onEdit={onEdit}
              onEditSchedule={onEditSchedule}
              onPublish={() => void publish()}
              publishAt={publishAt}
              onPublishAt={setPublishAt}
              releaseMode={releaseMode}
              onReleaseMode={setReleaseMode}
              publication={publication}
            />
          )}
          {publication?.checkinAcknowledged && (
            <PerformanceCheckinPanel id={id} timezone={performance.timezone} />
          )}
          {publication?.checkinAcknowledged && <PerformanceStaffPanel id={id} />}
          {publication && immutable && (
            <section className="performance-panel" aria-label={t('performances:publication')}>
              <h3>{t('performances:publication')}</h3>
              <dl className="publication-status">
                <div>
                  <dt>{t('performances:ticketing')}</dt>
                  <dd>{t(publication.ticketingAcknowledged ? 'synced' : 'notSynced')}</dd>
                </div>
                <div>
                  <dt>{t('performances:checkin')}</dt>
                  <dd>{t(publication.checkinAcknowledged ? 'synced' : 'notSynced')}</dd>
                </div>
              </dl>
              {pendingSync && (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(async () => setPublication(await getPublication(id)))}
                >
                  {t('performances:refresh')}
                </Button>
              )}
              <p>{t('performances:disruptionSupport')}</p>
              {publication.ticketingAcknowledged && performance.publicVisible && (
                <Link to={eventPath(performance.eventId)}>{t('performances:publicView')}</Link>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

function ReviewPerformance({
  event,
  performance,
  layout,
  sale,
  model,
  issues,
  immutable,
  disabled,
  ready,
  dirty,
  onEdit,
  onEditSchedule,
  onEditEvent,
  onPublish,
  publishAt,
  onPublishAt,
  releaseMode,
  onReleaseMode,
  publication,
}: {
  event: ManagedEvent;
  performance: ManagedPerformance;
  layout: LayoutDraft['layout'];
  sale: SaleDraft;
  model: SellingModel | null;
  issues: string[];
  immutable: boolean;
  disabled: boolean;
  ready: boolean;
  dirty: boolean;
  onEdit: () => void;
  onEditSchedule?: () => void;
  onEditEvent?: () => void;
  onPublish: () => void;
  publishAt: string;
  onPublishAt: (value: string) => void;
  releaseMode: 'SCHEDULED' | 'ON_APPROVAL';
  onReleaseMode: (value: 'SCHEDULED' | 'ON_APPROVAL') => void;
  publication: Publication | null;
}) {
  const { t, i18n } = useTranslation('performances');
  const format = (time: string | null) =>
    formatPerformanceDateTime(time, performance.timezone, i18n.resolvedLanguage);
  const review = publication?.review;
  const state =
    review?.state === 'RELEASED' && !publication?.ticketingAcknowledged ? 'PENDING' : review?.state;
  const releaseTime =
    review?.publishAt && review.publishAt !== null
      ? `${formatPerformanceDateTime(review.publishAt, performance.timezone, i18n.resolvedLanguage)} (${performance.timezone})`
      : t('scheduling:releaseWhenApproved');
  const release = publishAt ? checkPublishAt(publishAt, performance, Date.now()) : null;
  const releaseError = release && !release.ok ? t(`performances:publishAt_${release.reason}`) : '';
  function suggestPublishAt(instant: number) {
    onPublishAt(toPerformanceLocalDateTime(new Date(instant).toISOString(), performance.timezone));
  }
  const soon = Math.ceil((Date.now() + 15 * 60_000) / 300_000) * 300_000;
  const saleOpens = Date.parse(performance.saleStartAt ?? '');
  const activeOffers = sale.offers.filter((offer) => offer.active);
  const groups = new Map(sale.groups.map((group) => [group.id, group]));
  const activeGroupIds = new Set(activeOffers.map((offer) => offer.groupId));
  const capacity = sale.groups.reduce(
    (total, group) => (activeGroupIds.has(group.id) ? total + group.capacity : total),
    0,
  );
  // An offer without its own window follows the performance sale window.
  const sameTime = (own: string | null | undefined, shared: string | null | undefined) =>
    !own || !shared || Date.parse(own) === Date.parse(shared);
  const sameWindow = (offer: SaleDraft['offers'][number]) =>
    sameTime(offer.saleStartAt, performance.saleStartAt) &&
    sameTime(offer.saleEndAt, performance.saleEndAt);
  const stepFor = (issue: string): { label: string; go: () => void } | null => {
    if (issue === 'classificationMissingIssue')
      return onEditEvent ? { label: t('performances:reviewFixEvent'), go: onEditEvent } : null;
    if (['reviewMissingSaleStart', 'reviewSaleEnded'].includes(issue) && onEditSchedule)
      return { label: t('performances:reviewFixSchedule'), go: onEditSchedule };
    return { label: t('performances:reviewFixTickets'), go: onEdit };
  };
  const row = (label: string, value: React.ReactNode) => (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <section
      className="performance-panel performance-review"
      aria-labelledby="performance-review-heading"
    >
      <div className="performance-review-grid">
        <section className="performance-section-card">
          <h3>{t('performances:reviewShow')}</h3>
          <dl className="performance-review-summary">
            {row(t('performances:title'), event.title)}
            {model && row(t('performances:setupSellingModel'), t(sellingModelLabels[model]))}
            {row(
              t('performances:venueSpace'),
              <>
                {performance.venueName} · {performance.spaceName}
                <br />
                {performance.venueAddress}
              </>,
            )}
            {row(
              t('performances:reviewShowTimes'),
              <>
                {format(performance.startsAt)} – {format(performance.endsAt)}
              </>,
            )}
            {performance.doorsOpenAt &&
              row(t('performances:doorsOpenAt'), format(performance.doorsOpenAt))}
            {row(t('performances:timezone'), performance.timezone)}
          </dl>
        </section>
        <section className="performance-section-card">
          <h3>{t('performances:reviewSales')}</h3>
          <dl className="performance-review-summary">
            {row(
              t('performances:reviewSalesWindow'),
              <>
                {format(performance.saleStartAt)} – {format(performance.saleEndAt)}
              </>,
            )}
            {row(t('performances:maxPerAccount'), number.format(performance.maxPerAccount))}
            {row(
              t('performances:publicListing'),
              t(performance.publicVisible ? 'reviewPublic' : 'reviewPrivate'),
            )}
            {layout &&
              row(t('performances:reviewMapSections'), number.format(layout.sections.length))}
            {row(t('performances:reviewTotalCapacity'), number.format(capacity))}
          </dl>
          {!layout && <p className="performance-flow-help">{t('performances:reviewMapless')}</p>}
        </section>
      </div>
      <section className="performance-section-card">
        <h3>{t('performances:reviewTicketTypes')}</h3>
        {activeOffers.length > 0 ? (
          <ul className="performance-review-offers">
            {activeOffers.map((offer) => {
              const sectionLabel = groups.get(offer.groupId)?.sectionLabel;
              return (
                <li key={offer.id}>
                  <div className="performance-actions">
                    <strong>{offer.name}</strong>
                    <span>{currency.format(offer.price)}</span>
                  </div>
                  {sectionLabel && sectionLabel !== offer.name && <div>{sectionLabel}</div>}
                  {!sameWindow(offer) && (
                    <div>
                      {format(offer.saleStartAt)} – {format(offer.saleEndAt)}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>{t('performances:reviewNoActiveOffer')}</p>
        )}
      </section>
      {state && (
        <p role="status">
          {t(`shared:release_${state}`)} · {releaseTime}
        </p>
      )}
      {review?.reason && <p>{review.reason}</p>}
      {!immutable && !ready && (
        <div className="performance-feedback performance-review-issues">
          <p>
            <strong>{t('performances:reviewFixBeforePublishing')}</strong>
          </p>
          <ul>
            {dirty && (
              <li>
                {t('performances:reviewUnsavedTickets')}{' '}
                <button
                  type="button"
                  className="performance-issue-link"
                  disabled={disabled}
                  onClick={onEdit}
                >
                  {t('performances:reviewFixTickets')}
                </button>
              </li>
            )}
            {issues.map((issue) => {
              const fix = stepFor(issue);
              return (
                <li key={issue}>
                  {t(issue)}{' '}
                  {fix && (
                    <button
                      type="button"
                      className="performance-issue-link"
                      disabled={disabled}
                      onClick={fix.go}
                    >
                      {fix.label}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {!immutable && (
        <section className="performance-section-card performance-release">
          <h3>{t('scheduling:releaseChoice')}</h3>
          <fieldset className="performance-release-mode" disabled={disabled}>
            <legend className="performance-visually-hidden">{t('scheduling:releaseChoice')}</legend>
            <label className="performance-inline">
              <input
                type="radio"
                name="releaseMode"
                checked={releaseMode === 'ON_APPROVAL'}
                onChange={() => onReleaseMode('ON_APPROVAL')}
              />
              {t('scheduling:releaseOnApproval')}
            </label>
            <label className="performance-inline">
              <input
                type="radio"
                name="releaseMode"
                checked={releaseMode === 'SCHEDULED'}
                onChange={() => onReleaseMode('SCHEDULED')}
              />
              {t('scheduling:releaseScheduled')}
            </label>
          </fieldset>
          {releaseMode === 'ON_APPROVAL' && (
            <p className="performance-flow-help">{t('scheduling:releaseOnApprovalHelp')}</p>
          )}
          {releaseMode === 'SCHEDULED' && (
            <div className="performance-release-time performance-form">
              <PerformanceDateTimeField
                name="publishAt"
                timeZone={performance.timezone}
                label={t('shared:releasePublishAt')}
                value={publishAt}
                onChange={onPublishAt}
                required
                disabled={disabled}
                max={
                  performance.saleStartAt
                    ? toPerformanceLocalDateTime(performance.saleStartAt, performance.timezone)
                    : undefined
                }
                error={releaseError}
              />
              <div className="performance-chips">
                <button
                  type="button"
                  className="chip-button"
                  disabled={disabled || !(saleOpens > soon)}
                  onClick={() => suggestPublishAt(soon)}
                >
                  {t('performances:publishAtSoon')}
                </button>
                <button
                  type="button"
                  className="chip-button"
                  disabled={disabled || !(saleOpens > Date.now() + 60_000)}
                  onClick={() => suggestPublishAt(saleOpens)}
                >
                  {t('performances:publishAtSaleStart')}
                </button>
              </div>
            </div>
          )}
          <div className="performance-review-submit">
            <Button
              type="button"
              disabled={
                disabled || !ready || (releaseMode === 'SCHEDULED' && (!publishAt || !release?.ok))
              }
              onClick={onPublish}
              variant="primary"
            >
              {t('shared:releaseSend')}
            </Button>
          </div>
        </section>
      )}
    </section>
  );
}
