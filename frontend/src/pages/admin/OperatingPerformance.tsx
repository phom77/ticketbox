import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, MapPin, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiClientError } from '../../api/client';
import {
  completePerformance,
  getOperatingPerformance,
  getPerformanceDisruption,
  resumePerformanceSales,
  startPerformanceDisruption,
  type OperationsPerformance,
  type PerformanceDisruption,
} from '../../api/performanceOperations';
import { getDisruptionRequest, type DisruptionRequest } from '../../api/performanceScheduling';
import { OperationConfirmation } from './OperationConfirmation';
import { PerformanceImpact } from './PerformanceImpact';
import { PerformanceOperationForm } from './PerformanceOperationForm';
import { SaleStatus } from './SaleStatus';
import { namespace, operatingDate, type Action } from './performanceOperationsShared';

export function OperatingPerformance({
  id,
  back,
  requestId,
  action,
}: {
  id: string;
  back: string;
  requestId?: string;
  /** Opens the matching step once the performance allows it, for links from the live operations list. */
  action?: 'postpone' | 'cancel' | 'resume';
}) {
  const { t } = useTranslation(namespace);
  const [request, setRequest] = useState<DisruptionRequest | null>(null);
  const [detail, setDetail] = useState<OperationsPerformance>();
  const [status, setStatus] = useState<PerformanceDisruption | null>();
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [impactReady, setImpactReady] = useState(false);
  const [kind, setKind] = useState<'POSTPONE' | 'CANCEL' | null>(null);
  const [confirming, setConfirming] = useState<Action>();
  const [busy, setBusy] = useState(false);
  const [commandError, setCommandError] = useState('');
  const transaction = useRef<{ body: string; id: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const hasDetail = Boolean(detail);
  const operationPending = status?.state === 'PAUSING' || status?.state === 'RESUMING';
  const pending =
    operationPending ||
    Boolean(
      detail &&
      (status === undefined || !detail.ticketingAcknowledged || !detail.checkinAcknowledged),
    );

  useEffect(() => {
    if (hasDetail) heading.current?.focus();
  }, [hasDetail]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    async function load() {
      try {
        const [performance, operation] = await Promise.all([
          getOperatingPerformance(id, controller.signal),
          getPerformanceDisruption(id, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setDetail(performance);
        setStatus(operation);
        setLoadError('');
        if (
          !performance.ticketingAcknowledged ||
          !performance.checkinAcknowledged ||
          operation?.state === 'PAUSING' ||
          operation?.state === 'RESUMING'
        ) {
          timer = window.setTimeout(() => void load(), 3200);
        }
      } catch (failure) {
        if (controller.signal.aborted) return;
        setLoadError(
          failure instanceof ApiClientError && failure.status === 404
            ? t('performance-operations:showUnavailable')
            : failure instanceof Error
              ? failure.message
              : t('performance-operations:directoryFailed'),
        );
      }
    }
    void load();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [id, revision, t]);

  async function confirm() {
    if (!confirming || busy) return;
    setBusy(true);
    setCommandError('');
    try {
      if (confirming.kind === 'RESUME') await resumePerformanceSales(id, confirming.operationId);
      else if (confirming.kind === 'COMPLETE') await completePerformance(id);
      else {
        const body = JSON.stringify(confirming);
        if (transaction.current?.body !== body)
          transaction.current = { body, id: window.crypto.randomUUID() };
        await startPerformanceDisruption(id, confirming, transaction.current.id);
      }
      setConfirming(undefined);
      setKind(null);
      // Invalidate the previous safe-action state until Catalog returns the submitted operation.
      setStatus(undefined);
      setImpactReady(false);
      setRevision((value) => value + 1);
      heading.current?.focus();
    } catch (failure) {
      setCommandError(failure instanceof Error ? failure.message : t('performances:saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!requestId) return;
    const controller = new AbortController();
    getDisruptionRequest(requestId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted && result.request.state === 'REQUESTED')
          setRequest(result.request);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [requestId]);

  function openConfirmation(action: Action) {
    setCommandError('');
    setConfirming(
      request && (action.kind === 'POSTPONE' || action.kind === 'CANCEL')
        ? { ...action, requestId: request.id }
        : action,
    );
  }

  const operationAllowed = Boolean(
    detail &&
    ['ON_SALE', 'SOLD_OUT'].includes(detail.status) &&
    detail.ticketingAcknowledged &&
    (!detail.salesSuspended || detail.organizerPaused) &&
    status !== undefined &&
    (!status || status.state === 'RESUMED') &&
    !loadError,
  );
  const canOperate = operationAllowed && impactReady;
  const requestedKind = canOperate && !kind && request ? request.kind : null;
  const canResume =
    detail && status?.state === 'PAUSED' && Date.now() < Date.parse(detail.saleEndAt) && !loadError;
  const canComplete = canOperate && detail && Date.now() >= Date.parse(detail.endsAt);

  const actionApplied = useRef(false);
  useEffect(() => {
    if (actionApplied.current || !action) return;
    if ((action === 'postpone' || action === 'cancel') && canOperate) {
      actionApplied.current = true;
      setKind(action === 'postpone' ? 'POSTPONE' : 'CANCEL');
    } else if (action === 'resume' && canResume && status) {
      actionApplied.current = true;
      openConfirmation({ kind: 'RESUME', operationId: status.id });
    }
    // openConfirmation only reads state that is already in the dependency list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, canOperate, canResume, status]);

  return (
    <div className="performance-ops">
      <nav>
        <Link to={back} className="performance-ops-back">
          <ArrowLeft size={16} aria-hidden />
          {t('performance-operations:back')}
        </Link>
      </nav>
      {!detail && (
        <header className="performance-ops-title">
          <h1>{t('performances:operations')}</h1>
        </header>
      )}
      {loadError && (
        <div className="performance-ops-message" role="alert">
          {loadError}{' '}
          <button
            className="button button-secondary"
            type="button"
            onClick={() => setRevision((value) => value + 1)}
          >
            {t('performances:refresh')}
          </button>
        </div>
      )}
      {!detail && !loadError && <p role="status">{t('performance-operations:loadingShow')}</p>}
      {detail && (
        <>
          <header className="performance-ops-title performance-ops-show-title">
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {detail.title}
              </h1>
              <p>
                <MapPin size={16} aria-hidden />
                {detail.venueName} · {detail.spaceName}
              </p>
            </div>
            <SaleStatus performance={detail} />
          </header>
          <dl className="performance-ops-panel performance-ops-facts">
            <div>
              <dt>{t('performances:startsAt')}</dt>
              <dd>{operatingDate(detail.startsAt, detail)}</dd>
            </div>
            <div>
              <dt>{t('performances:endsAt')}</dt>
              <dd>{operatingDate(detail.endsAt, detail)}</dd>
            </div>
            <div>
              <dt>{t('performances:timezone')}</dt>
              <dd>{detail.timezone.replace(/_/g, ' ')}</dd>
            </div>
            <div>
              <dt>{t('performance-operations:saleWindow')}</dt>
              <dd>
                {operatingDate(detail.saleStartAt, detail)} –{' '}
                {operatingDate(detail.saleEndAt, detail)}
              </dd>
            </div>
          </dl>
          <div className="performance-ops-detail">
            <PerformanceImpact
              id={id}
              revision={revision}
              state={status?.state}
              onAvailability={setImpactReady}
            />
            <section
              className="performance-ops-panel performance-ops-actions"
              aria-labelledby="performance-actions-title"
            >
              <div className="performance-ops-section-title">
                <h2 id="performance-actions-title">
                  {t('performance-operations:changeManagement')}
                </h2>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-label={t('performances:refresh')}
                  onClick={() => setRevision((value) => value + 1)}
                >
                  <RefreshCw size={16} aria-hidden />
                </button>
              </div>
              {status && (
                <div className="performance-ops-operation">
                  <strong>{t(`operation_${status.state}`)}</strong>
                  <p>{status.reason}</p>
                </div>
              )}
              {pending && (
                <p role="status" className="performance-ops-muted">
                  {t('performance-operations:syncing')}
                </p>
              )}
              <dl className="performance-ops-sync">
                <div>
                  <dt>{t('performances:ticketing')}</dt>
                  <dd>
                    {t(
                      detail.ticketingAcknowledged
                        ? 'performances:synced'
                        : 'performances:notSynced',
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{t('performances:checkin')}</dt>
                  <dd>
                    {t(
                      detail.checkinAcknowledged ? 'performances:synced' : 'performances:notSynced',
                    )}
                  </dd>
                </div>
              </dl>
              {canOperate && !kind && (
                <div className="performance-ops-choices">
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setKind('POSTPONE')}
                  >
                    {t('performances:postpone')}
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setKind('CANCEL')}
                  >
                    {t('performances:cancelPerformance')}
                  </button>
                  {canComplete && (
                    <button
                      type="button"
                      className="button button-secondary"
                      onClick={() => openConfirmation({ kind: 'COMPLETE' })}
                    >
                      {t('performances:complete')}
                    </button>
                  )}
                </div>
              )}
              {(kind ?? requestedKind) && canOperate && (
                <PerformanceOperationForm
                  key={kind ?? requestedKind}
                  performance={detail}
                  kind={(kind ?? requestedKind)!}
                  request={request ?? undefined}
                  onCancel={() => setKind(null)}
                  onReview={openConfirmation}
                />
              )}
              {canResume && status && (
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => openConfirmation({ kind: 'RESUME', operationId: status.id })}
                >
                  {t('performances:resume')}
                </button>
              )}
              {!canOperate && !canResume && !pending && (
                <p className="performance-ops-muted">
                  {t(
                    operationAllowed
                      ? 'performance-operations:waitForImpact'
                      : 'performance-operations:noActions',
                  )}
                </p>
              )}
            </section>
          </div>
          {confirming && (
            <OperationConfirmation
              action={confirming}
              performance={detail}
              busy={busy}
              error={commandError}
              onDismiss={() => setConfirming(undefined)}
              onConfirm={() => void confirm()}
            />
          )}
        </>
      )}
    </div>
  );
}
