import { useTranslation } from 'react-i18next';
import { useEffect, useId, useRef, useState } from 'react';
import { Client, TickerStrategy, type IMessage } from '@stomp/stompjs';
import { AppWindow, Bell, Check, CircleSlash, Clock, RefreshCwOff, Users } from 'lucide-react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ApiClientError, apiBaseUrl, isRequestCanceled } from '../../api/client';
import { getConcert, type ConcertDetail } from '../../api/concerts';
import { eventPath, getEventPerformance } from '../../api/performances';
import { concertTitle } from '../../features/concert/concertText';
import { getAuthToken } from '../../features/auth/tokenCookie';
import {
  clearStoredQueueAdmission,
  joinQueue,
  getQueueStatus,
  leaveQueue,
  storeQueueAdmission,
  type QueueStatusResponse,
} from '../../api/queue';
import { dateFormatter, numberFormatter } from '../../data/formatters';
import { useAuth } from '../../features/auth/AuthContext';
import {
  enableAdmissionAlert,
  signalAdmission,
  useDuplicateTab,
} from '../../features/queue/admissionAlert';
import {
  checklistComplete,
  etaRange,
  queueProgress,
  queueSocketUrl,
} from '../../features/queue/waitingRoom';
import { parseQuantity } from '../../features/ticketSelection/selection';
import { useCountdown } from '../../hooks/useCountdown';
import { translate } from '../../i18n';
import { Button, ButtonLink, Callout } from '../../components/audience';
import { useEventPosters } from '../../features/event/useEventPosters';
import { BookingHeader } from './BookingHeader';
import { purchasePaths } from '../../features/event/eventView';
import './WaitingRoomPage.css';

const eventDateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });
const timeFormat = dateFormatter({ timeStyle: 'medium' });
const counts = numberFormatter({ maximumFractionDigits: 0 });
type QueueEvent = Pick<
  ConcertDetail,
  'title' | 'translations' | 'eventDate' | 'venueName' | 'saleStartAt'
> & { posterUrl?: string | null };

const queueTitles = {
  WAITING_ROOM: 'waitingRoomPage_banDaOTrongPhongChoAn',
  WAITING: 'waitingRoomPage_banDangXepHang',
  ADMITTED: 'waitingRoomPage_admitted',
  EXPIRED: 'waitingRoomPage_phienHangChoCuaBanDaKet',
  LEFT: 'waitingRoomPage_phienHangChoCuaBanDaKet',
} as const;
const queueProblems = {
  preparing: 'waitingRoomPage_hangChoDangChuanBiDangThu',
  unavailable: 'waitingRoomPage_queueUnavailable',
  rateLimit: 'waitingRoomPage_coQuaNhieuYeuCauHangCho',
  joinFailed: 'waitingRoomPage_khongTheTruyCapPhongChoVui',
  pollFailed: 'waitingRoomPage_statusRetry',
  admissionUnconfirmed: 'waitingRoomPage_admissionUnconfirmed',
} as const;

function queueUnavailable(error: unknown) {
  return error instanceof ApiClientError && [400, 403, 404, 409, 410].includes(error.status);
}

export function WaitingRoomPage() {
  const { t } = useTranslation('customer');
  const { id, eventId } = useParams();
  const navigate = useNavigate();
  const [eventDetails, setEventDetails] = useState<QueueEvent | null>(null);
  const [detailsFailed, setDetailsFailed] = useState(false);
  const [queueStatus, setQueueStatus] = useState<QueueStatusResponse | null>(null);
  const [joining, setJoining] = useState(true);
  const [interrupted, setInterrupted] = useState(false);
  const [problem, setProblem] = useState<keyof typeof queueProblems | null>(null);
  const [retry, setRetry] = useState(0);
  const [leavingConcert, setLeavingConcert] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [maxAhead, setMaxAhead] = useState(0);
  const [alerts, setAlerts] = useState<'off' | 'on' | 'sound-only'>('off');
  const [paymentReady, setPaymentReady] = useState(false);
  const alertsRef = useRef(false);
  const { user } = useAuth();
  const { search } = useLocation();
  const getPoster = useEventPosters([eventId ?? id]);
  const duplicateTab = useDuplicateTab(id);
  const leaving = leavingConcert === id;
  const leavingRef = useRef(false);
  const stopWaitingRef = useRef<(() => void) | null>(null);
  const paths = id ? purchasePaths({ id, eventId }) : null;
  const detailsPath = paths?.details ?? (eventId ? eventPath(eventId) : '/');
  const seatsPath = paths?.selection ?? detailsPath + '/tickets';

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    const detail = eventId
      ? getEventPerformance(eventId, id, signal).then(({ event, performance }) => ({
          title: event.title,
          eventDate: performance.startsAt,
          venueName: performance.venueName,
          saleStartAt: performance.saleStartAt,
        }))
      : getConcert(id, signal);
    void detail
      .then((result) => {
        if (!signal.aborted) setEventDetails(result);
      })
      .catch((error: unknown) => {
        if (!signal.aborted && !isRequestCanceled(error)) setDetailsFailed(true);
      });
    return () => controller.abort();
  }, [eventId, id]);

  useEffect(() => {
    if (!id) return;
    const concertId = id;
    leavingRef.current = false;
    const controller = new AbortController();
    const { signal } = controller;
    let finished = false;
    let stompClient: Client | null = null;
    let refreshTimer: number | undefined;
    let requestInProgress = false;
    let joinRetryTimer: number | undefined;
    let joinAttempts = 0;
    let pollAfterMs: number | undefined;

    function stopRealtime() {
      const client = stompClient;
      stompClient = null;
      void client?.deactivate();
    }

    function stopWaiting() {
      controller.abort();
      window.clearTimeout(refreshTimer);
      window.clearTimeout(joinRetryTimer);
      stopRealtime();
    }

    stopWaitingRef.current = stopWaiting;

    function scheduleRefresh() {
      window.clearTimeout(refreshTimer);
      if (!signal.aborted && !finished && !leavingRef.current) {
        const delay =
          pollAfterMs == null
            ? 12_000 + Math.random() * 3_000
            : pollAfterMs * (0.8 + Math.random() * 0.4);
        refreshTimer = window.setTimeout(refreshStatus, delay);
      }
    }

    function handleStatus(nextStatus: QueueStatusResponse) {
      if (signal.aborted || finished || leavingRef.current) return;
      if (nextStatus.status === 'ADMITTED') {
        const expiry = nextStatus.sessionExpiresAt ? Date.parse(nextStatus.sessionExpiresAt) : NaN;
        if (
          !Number.isFinite(expiry) ||
          expiry <= Date.now() ||
          !storeQueueAdmission(concertId, nextStatus)
        ) {
          setProblem('admissionUnconfirmed');
          return;
        }
        finished = true;
        stopWaiting();
        setQueueStatus(nextStatus);
        setProblem(null);
        if (alertsRef.current)
          signalAdmission(
            translate('customer:waitingRoomPage_admittedAlertTitle'),
            translate('customer:waitingRoomPage_admittedAlertBody'),
          );
        navigate(seatsPath + search, { replace: true });
        return;
      }

      if (nextStatus.status === 'EXPIRED' || nextStatus.status === 'LEFT') {
        finished = true;
        stopWaiting();
      } else {
        pollAfterMs = nextStatus.pollAfterMs;
        const nearFront =
          nextStatus.status === 'WAITING' &&
          nextStatus.position != null &&
          nextStatus.position <= 1_000;
        if (pollAfterMs == null || nearFront) connectRealtime();
        else {
          stopRealtime();
          setInterrupted(false);
        }
      }
      setQueueStatus(nextStatus);
      setUpdatedAt(new Date());
      if (nextStatus.peopleAhead != null) {
        const ahead = nextStatus.peopleAhead;
        setMaxAhead((current) => Math.max(current, ahead));
      }
      setProblem(null);
      setJoining(false);
    }

    async function refreshStatus() {
      if (signal.aborted || finished || requestInProgress || leavingRef.current) return;
      requestInProgress = true;
      try {
        handleStatus(await getQueueStatus(concertId, signal));
      } catch (error) {
        if (!signal.aborted && !isRequestCanceled(error) && !leavingRef.current) {
          finished = queueUnavailable(error);
          if (finished) stopWaiting();
          setProblem(finished ? 'unavailable' : 'pollFailed');
          setJoining(false);
        }
      } finally {
        requestInProgress = false;
        scheduleRefresh();
      }
    }

    async function join() {
      if (signal.aborted || leavingRef.current) return;
      clearStoredQueueAdmission();
      setJoining(true);
      setProblem(null);
      setInterrupted(false);

      try {
        handleStatus(await joinQueue(concertId, signal));
        scheduleRefresh();
      } catch (error) {
        if (signal.aborted || isRequestCanceled(error) || leavingRef.current) return;
        if (
          error instanceof ApiClientError &&
          [429, 503].includes(error.status) &&
          joinAttempts < 6
        ) {
          const delay = Math.min(5_000, 1_000 * 2 ** joinAttempts++) + Math.random() * 500;
          setProblem('preparing');
          joinRetryTimer = window.setTimeout(join, delay);
          return;
        }
        setJoining(false);
        setProblem(
          queueUnavailable(error)
            ? 'unavailable'
            : error instanceof ApiClientError && error.status === 429
              ? 'rateLimit'
              : 'joinFailed',
        );
      }
    }

    function connectRealtime() {
      if (stompClient) return;
      const token = getAuthToken();
      if (!token) return;

      function onInterrupted() {
        if (!signal.aborted && !finished && !leavingRef.current && stompClient === client) {
          setInterrupted(true);
        }
      }

      const client = new Client({
        brokerURL: queueSocketUrl(apiBaseUrl, window.location.href),
        connectHeaders: { Authorization: 'Bearer ' + token },
        reconnectDelay: 5_000 + Math.random() * 5_000,
        heartbeatIncoming: 10_000,
        heartbeatOutgoing: 10_000,
        // Background tabs throttle page timers, which would starve the server of heartbeats.
        heartbeatStrategy: TickerStrategy.Worker,
        onConnect: () => {
          if (signal.aborted || finished || leavingRef.current || stompClient !== client) return;
          setInterrupted(false);
          if (pollAfterMs == null) {
            window.clearTimeout(refreshTimer);
            void refreshStatus();
          }
          client.subscribe('/user/queue/concerts/' + concertId, (message: IMessage) => {
            if (signal.aborted || finished || leavingRef.current || stompClient !== client) return;
            try {
              handleStatus(JSON.parse(message.body) as QueueStatusResponse);
              setInterrupted(false);
            } catch {
              onInterrupted();
            }
          });
          client.publish({
            destination: '/app/queue/subscribe',
            body: JSON.stringify({ concertId }),
          });
        },
        onStompError: onInterrupted,
        onWebSocketClose: onInterrupted,
      });
      stompClient = client;
      client.activate();
    }

    void join();
    return () => {
      stopWaiting();
      if (stopWaitingRef.current === stopWaiting) stopWaitingRef.current = null;
    };
    // `search` only carries the requested quantity forward to ticket selection.
  }, [id, navigate, retry, search, seatsPath]);

  async function leave() {
    const stopWaiting = stopWaitingRef.current;
    if (!id || leavingRef.current || !stopWaiting) return;
    leavingRef.current = true;
    setLeavingConcert(id);
    stopWaiting();
    try {
      await leaveQueue(id);
    } catch {
      // The user can still return to the event if leaving could not be confirmed.
    }
    if (stopWaitingRef.current !== stopWaiting) return;
    clearStoredQueueAdmission();
    navigate(detailsPath);
  }

  const inRoom = queueStatus?.status === 'WAITING_ROOM';
  const inQueue = queueStatus?.status === 'WAITING';
  const admitted = queueStatus?.status === 'ADMITTED';
  const expired = queueStatus?.status === 'EXPIRED' || queueStatus?.status === 'LEFT';
  const unavailable = problem === 'unavailable';
  const canRetry = problem === 'joinFailed' || problem === 'rateLimit';
  const saleStartAt = eventDetails?.saleStartAt;
  const roomOpensAt =
    saleStartAt && Number.isFinite(Date.parse(saleStartAt)) ? saleStartAt : undefined;
  const peopleAhead = queueStatus?.peopleAhead;
  const position = peopleAhead ?? queueStatus?.position;
  const estimate = queueStatus?.estimatedWaitSeconds;
  const title = unavailable
    ? 'waitingRoomPage_hangChoDaDong'
    : queueStatus
      ? queueTitles[queueStatus.status]
      : canRetry
        ? 'waitingRoomPage_joinFailed'
        : 'waitingRoomPage_dangChuanBiViTriCuaBan';

  const range = etaRange(estimate);
  const progress = queueProgress(peopleAhead, maxAhead);
  const quantity = parseQuantity(search);
  const showStatus = !expired && !unavailable;
  const checklist = { signedIn: Boolean(user), paymentReady, quantity };

  async function turnOnAlerts() {
    alertsRef.current = true;
    setAlerts(await enableAdmissionAlert());
  }

  const eventTitleText = eventDetails
    ? concertTitle(eventDetails)
    : t('customer:waitingRoomPage_hangChoMuaVe');
  const poster = getPoster(eventId ?? id);
  const feedbackKey = problem ? queueProblems[problem] : 'waitingRoomPage_liveFallback';
  const feedbackTitle =
    problem === 'preparing'
      ? 'purchase:waitingProblemPreparing'
      : problem === 'admissionUnconfirmed'
        ? 'purchase:waitingProblemAccess'
        : canRetry
          ? 'customer:waitingRoomPage_joinFailed'
          : 'purchase:waitingProblemReconnecting';
  const StatusIcon = admitted
    ? Check
    : expired || unavailable
      ? CircleSlash
      : inQueue
        ? Users
        : Clock;

  return (
    <div className="wr-page">
      <BookingHeader
        variant="stage"
        title={eventTitleText}
        posterUrl={poster ?? eventDetails?.posterUrl}
        step="queue"
        meta={
          eventDetails ? (
            <>
              <time dateTime={eventDetails.eventDate}>
                {eventDateTime.format(new Date(eventDetails.eventDate))}
              </time>{' '}
              · {eventDetails.venueName}
            </>
          ) : detailsFailed ? (
            t('customer:waitingRoomPage_khongTheTaiThongTinBuoiBieu')
          ) : null
        }
      />

      {duplicateTab && showStatus ? (
        <Callout
          tone="warning"
          role="alert"
          title={t('purchase:waitingDuplicateTitle')}
          description={t('customer:waitingRoomPage_duplicateTab')}
        />
      ) : null}

      <section
        className="wr-card"
        aria-labelledby="waiting-purchase-title"
        data-state={
          admitted ? 'admitted' : expired || unavailable ? 'closed' : inQueue ? 'queue' : 'room'
        }
      >
        {admitted || expired || unavailable ? (
          <span className="wr-icon" aria-hidden="true">
            <StatusIcon />
          </span>
        ) : null}
        <div aria-live="polite">
          <h2 id="waiting-purchase-title" className="wr-title">
            {t(title)}
          </h2>
        </div>

        {expired || unavailable ? (
          <>
            <p className="wr-body">
              {t(
                expired
                  ? 'waitingRoomPage_hayThamGiaLaiDeYeuCau'
                  : 'waitingRoomPage_queueUnavailable',
              )}
            </p>
            <ButtonLink variant="primary" to={detailsPath}>
              {t('customer:waitingRoomPage_backToEvent')}
            </ButtonLink>
          </>
        ) : null}

        {joining && !queueStatus && !problem ? (
          <div
            className="wr-skeleton"
            role="status"
            aria-label={t('customer:waitingRoomPage_dangChuanBiViTriCuaBan')}
          />
        ) : null}

        {admitted ? <p className="wr-body">{t('purchase:waitingAdmittedBody')}</p> : null}

        {inRoom && !unavailable ? (
          <>
            {roomOpensAt ? <OpeningCountdown opensAt={roomOpensAt} /> : null}
            {roomOpensAt ? (
              <p className="wr-meta">
                {t('purchase:waitingOpensOn', {
                  date: eventDateTime.format(new Date(roomOpensAt)),
                })}
              </p>
            ) : null}
            <p className="wr-body">{t('customer:waitingRoomPage_viTriCuaBanSeDuocPhan')}</p>
          </>
        ) : null}

        {inQueue && !unavailable ? (
          <>
            {position != null ? (
              <dl className="wr-figure">
                <dt>
                  {t(
                    peopleAhead != null
                      ? 'waitingRoomPage_nguoiPhiaTruoc'
                      : 'waitingRoomPage_viTri',
                  )}
                </dt>
                <dd>{counts.format(position)}</dd>
              </dl>
            ) : null}
            {position != null && peopleAhead != null ? (
              <QueueAnnouncer
                position={position}
                label={t('customer:waitingRoomPage_nguoiPhiaTruoc')}
                format={(value) => counts.format(value)}
              />
            ) : null}
            {peopleAhead != null ? (
              <div
                className="wr-progress"
                role="progressbar"
                aria-label={t('customer:waitingRoomPage_progress')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(progress * 100)}
              >
                <span
                  className="wr-progress-fill"
                  style={{ inlineSize: Math.round(progress * 100) + '%' }}
                />
                <span
                  className="wr-progress-marker"
                  style={{ insetInlineStart: `calc(${Math.round(progress * 100)}% - 12px)` }}
                />
              </div>
            ) : null}
            <p className="wr-eta">
              {range === null
                ? t('customer:waitingRoomPage_noEstimate')
                : t('customer:waitingRoomPage_estimate', {
                    duration:
                      range.high <= 1
                        ? t('customer:waitingRoomPage_khoang1Phut')
                        : t('customer:waitingRoomPage_etaRange', {
                            low: counts.format(range.low),
                            high: counts.format(range.high),
                          }),
                  })}
            </p>
          </>
        ) : null}

        {showStatus &&
        typeof queueStatus?.waitingRoomCount === 'number' &&
        typeof queueStatus.queueSize === 'number' ? (
          <p className="wr-meta">
            {t('customer:waitingRoomPage_roomCount', { count: queueStatus.waitingRoomCount })}
            {' · '}
            {t('customer:waitingRoomPage_queueCount', { count: queueStatus.queueSize })}
          </p>
        ) : null}

        {showStatus && updatedAt ? (
          <p className="wr-meta">
            {t('customer:waitingRoomPage_updatedAt', { time: timeFormat.format(updatedAt) })}
          </p>
        ) : null}

        {showStatus && (problem || interrupted) ? (
          <div className="wr-feedback">
            <Callout
              tone={canRetry ? 'danger' : 'warning'}
              role={canRetry ? 'alert' : 'status'}
              title={t(feedbackTitle)}
              description={t(feedbackKey)}
            />
          </div>
        ) : null}

        <div className="wr-actions">
          {canRetry ? (
            <Button variant="primary" onClick={() => setRetry((key) => key + 1)}>
              {t('customer:waitingRoomPage_tryAgain')}
            </Button>
          ) : null}
          {canRetry ? (
            <ButtonLink to={detailsPath}>{t('customer:waitingRoomPage_backToEvent')}</ButtonLink>
          ) : showStatus && !admitted ? (
            <Button variant="secondary" disabled={leaving} onClick={() => void leave()}>
              {t(leaving ? 'waitingRoomPage_leaving' : 'waitingRoomPage_leaveQueue')}
            </Button>
          ) : null}
          {showStatus && (inQueue || inRoom) ? (
            <Button
              variant="primary"
              icon={<Bell size={16} aria-hidden="true" />}
              disabled={alerts !== 'off'}
              onClick={() => void turnOnAlerts()}
            >
              {t(
                alerts === 'on'
                  ? 'customer:waitingRoomPage_alertsOn'
                  : alerts === 'sound-only'
                    ? 'customer:waitingRoomPage_alertsSoundOnly'
                    : 'customer:waitingRoomPage_alertsOff',
              )}
            </Button>
          ) : null}
        </div>
      </section>

      {showStatus ? (
        <>
          <section className="wr-panel" aria-labelledby="waiting-checklist-title">
            <h2 id="waiting-checklist-title">{t('customer:waitingRoomPage_checklist')}</h2>
            <ul className="wr-checklist">
              <li data-done={checklist.signedIn}>
                <Check size={18} aria-hidden="true" />
                <span>
                  {t(
                    checklist.signedIn
                      ? 'customer:waitingRoomPage_checkSignedIn'
                      : 'customer:waitingRoomPage_checkSignedOut',
                  )}
                </span>
              </li>
              <li data-done={checklist.paymentReady}>
                <label>
                  <input
                    type="checkbox"
                    checked={paymentReady}
                    onChange={(event) => setPaymentReady(event.target.checked)}
                  />
                  <span>{t('customer:waitingRoomPage_checkPayment')}</span>
                </label>
              </li>
              <li data-done={quantity >= 1}>
                <Check size={18} aria-hidden="true" />
                <span>{t('customer:waitingRoomPage_checkQuantity', { count: quantity })}</span>
              </li>
            </ul>
            {checklistComplete(checklist) ? (
              <p className="wr-ready" role="status">
                {t('customer:waitingRoomPage_checklistReady')}
              </p>
            ) : null}
          </section>

          <section className="wr-tips-section" aria-labelledby="waiting-tips-title">
            <h2 id="waiting-tips-title" className="sr-only">
              {t('purchase:waitingTipsTitle')}
            </h2>
            <ul className="wr-tips">
              {[
                {
                  Icon: AppWindow,
                  title: t('purchase:tipOneTabTitle'),
                  body: t('purchase:tipOneTabBody'),
                },
                {
                  Icon: RefreshCwOff,
                  title: t('purchase:tipNoRefreshTitle'),
                  body: t('purchase:tipNoRefreshBody'),
                },
                {
                  Icon: Bell,
                  title: t('purchase:tipAlertTitle'),
                  body: t('purchase:tipAlertBody'),
                },
              ].map(({ Icon, title: tipTitle, body }) => (
                <li key={tipTitle}>
                  <Icon size={28} aria-hidden="true" />
                  <div>
                    <strong>{tipTitle}</strong>
                    <span>{body}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}

      <div className="wr-strip">
        <div className="wr-strip-inner">
          <span className="wr-strip-title">{t('purchase:waitingSeatsTitle')}</span>
          <span className="wr-strip-note">{t('purchase:waitingSeatsNote')}</span>
        </div>
      </div>
    </div>
  );
}

/** Reads the place in line aloud only when it crosses a threshold, not on every poll. */
function QueueAnnouncer({
  position,
  label,
  format,
}: {
  position: number;
  label: string;
  format: (value: number) => string;
}) {
  const bucket = [10, 100, 500, 1000].find((limit) => position <= limit) ?? Infinity;
  const [announced, setAnnounced] = useState<{ bucket: number; text: string } | null>(null);
  if (announced?.bucket !== bucket) setAnnounced({ bucket, text: label + ': ' + format(position) });
  return (
    <p className="sr-only" role="status">
      {announced?.text}
    </p>
  );
}

function OpeningCountdown({ opensAt }: { opensAt: string }) {
  const { t } = useTranslation('customer');
  const countdown = useCountdown(opensAt);
  const labelId = useId();
  if (countdown.isExpired) return <p>{t('customer:waitingRoomPage_waitForQueue')}</p>;

  return (
    <p className="wr-countdown">
      <span id={labelId}>{t('customer:waitingRoomPage_moBanVeSau')}</span>
      <strong role="timer" aria-labelledby={labelId}>
        {countdown.formatted}
      </strong>
    </p>
  );
}
