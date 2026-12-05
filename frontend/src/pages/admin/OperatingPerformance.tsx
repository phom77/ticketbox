import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, RefreshCw } from 'lucide-react';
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
import {
  Badge,
  Button,
  Callout,
  Card,
  DescriptionList,
  IconButton,
  Page,
  PageHeader,
  type BadgeTone,
} from '../../components/ui';
import { OperationConfirmation } from './OperationConfirmation';
import { PerformanceImpact } from './PerformanceImpact';
import { PerformanceOperationForm } from './PerformanceOperationForm';
import { SaleStatus } from './SaleStatus';
import { namespace, operatingDate, type Action } from './performanceOperationsShared';
import './adminLiveOps.css';

const operationTones: Record<PerformanceDisruption['state'], BadgeTone> = {
  PAUSING: 'info',
  PAUSED: 'warning',
  CANCELLED: 'danger',
  RESUMING: 'info',
  RESUMED: 'success',
};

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
  const frame = useRef<HTMLDivElement>(null);
  const focusHeading = () => {
    const heading = frame.current?.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus();
  };
  const hasDetail = Boolean(detail);
  const operationPending = status?.state === 'PAUSING' || status?.state === 'RESUMING';
  const pending =
    operationPending ||
    Boolean(
      detail &&
      (status === undefined || !detail.ticketingAcknowledged || !detail.checkinAcknowledged),
    );

  useEffect(() => {
    if (hasDetail) focusHeading();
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
      focusHeading();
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

  const refresh = () => setRevision((value) => value + 1);
  return (
    <Page>
      <div ref={frame}>
        {!detail ? (
          <PageHeader
            title={t('performances:operations')}
            back={{ to: back, label: t('performance-operations:back') }}
          />
        ) : (
          <PageHeader
            variant="entity"
            back={{ to: back, label: t('performance-operations:back') }}
            title={detail.title}
            badges={<SaleStatus performance={detail} />}
            meta={
              <span className="lo-meta">
                <MapPin size={16} aria-hidden="true" />
                {detail.venueName} · {detail.spaceName}
              </span>
            }
          />
        )}
      </div>
      {loadError && (
        <Callout
          tone="danger"
          role="alert"
          title={loadError}
          actions={<Button onClick={refresh}>{t('performances:refresh')}</Button>}
        />
      )}
      {!detail && !loadError && <p role="status">{t('performance-operations:loadingShow')}</p>}
      {detail && (
        <>
          <Card>
            <DescriptionList
              columns={3}
              items={[
                {
                  label: t('performances:startsAt'),
                  value: operatingDate(detail.startsAt, detail),
                },
                { label: t('performances:endsAt'), value: operatingDate(detail.endsAt, detail) },
                { label: t('performances:timezone'), value: detail.timezone.replace(/_/g, ' ') },
                {
                  label: t('performance-operations:saleWindow'),
                  value: `${operatingDate(detail.saleStartAt, detail)} – ${operatingDate(detail.saleEndAt, detail)}`,
                  wide: true,
                },
              ]}
            />
          </Card>
          <div className="lo-frame">
            <div className="lo-detail">
              <PerformanceImpact
                id={id}
                revision={revision}
                state={status?.state}
                onAvailability={setImpactReady}
              />
              <Card
                title={t('performance-operations:changeManagement')}
                action={
                  <IconButton
                    label={t('performances:refresh')}
                    icon={<RefreshCw size={16} aria-hidden="true" />}
                    onClick={refresh}
                  />
                }
              >
                {status && (
                  <div className="lo-operation">
                    <Badge tone={operationTones[status.state]}>
                      {t(`operation_${status.state}`)}
                    </Badge>
                    <p>{status.reason}</p>
                  </div>
                )}
                {pending && (
                  <p role="status" className="lo-muted">
                    {t('performance-operations:syncing')}
                  </p>
                )}
                <DescriptionList
                  items={[
                    {
                      label: t('performances:ticketing'),
                      value: (
                        <Badge tone={detail.ticketingAcknowledged ? 'success' : 'warning'}>
                          {t(
                            detail.ticketingAcknowledged
                              ? 'performances:synced'
                              : 'performances:notSynced',
                          )}
                        </Badge>
                      ),
                    },
                    {
                      label: t('performances:checkin'),
                      value: (
                        <Badge tone={detail.checkinAcknowledged ? 'success' : 'warning'}>
                          {t(
                            detail.checkinAcknowledged
                              ? 'performances:synced'
                              : 'performances:notSynced',
                          )}
                        </Badge>
                      ),
                    },
                  ]}
                />
                {canOperate && !kind && (
                  <div className="lo-choices">
                    <Button onClick={() => setKind('POSTPONE')}>
                      {t('performances:postpone')}
                    </Button>
                    <Button variant="danger" onClick={() => setKind('CANCEL')}>
                      {t('performances:cancelPerformance')}
                    </Button>
                    {canComplete && (
                      <Button onClick={() => openConfirmation({ kind: 'COMPLETE' })}>
                        {t('performances:complete')}
                      </Button>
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
                  <div className="lo-choices">
                    <Button
                      variant="primary"
                      onClick={() => openConfirmation({ kind: 'RESUME', operationId: status.id })}
                    >
                      {t('performances:resume')}
                    </Button>
                  </div>
                )}
                {!canOperate && !canResume && !pending && (
                  <p className="lo-muted">
                    {t(
                      operationAllowed
                        ? 'performance-operations:waitForImpact'
                        : 'performance-operations:noActions',
                    )}
                  </p>
                )}
              </Card>
            </div>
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
    </Page>
  );
}
