import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarPlus, CloudOff, Maximize2, RefreshCw, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import { getTicket, type Ticket } from '../../api/tickets';
import { BuyerState } from '../../components/audience';
import { DetailSkeleton } from '../../components/audience';
import { Button, ButtonLink, Callout, Card, DescriptionList } from '../../components/audience';
import { dateFormatter } from '../../data/formatters';
import { useModalScrollLock } from '../../hooks/useModalScrollLock';
import { useAuth } from '../../features/auth/AuthContext';
import { concertTitle } from '../../features/concert/concertText';
import {
  hasPerformanceDetails,
  loadConcertView,
  ticketView,
  type EventView,
} from '../../features/event/eventView';
import { seatDescription } from '../../features/performance/checkoutPresentation';
import { buildIcs, downloadIcs } from '../../features/ticket/calendar';
import { DisruptionBanners } from './DisruptionBanners';
import { TicketTransferPanel } from './TicketTransferPanel';
import { WalletHeader } from './WalletParts';
import { WalletPass } from './WalletPass';
import { ticketStatusKeys, ticketStatusTones } from '../../features/ticket/walletTabs';
import {
  loadOfflineTicket,
  removeOfflineTicket,
  saveOfflineTicket,
} from '../../features/ticket/offlineTicket';
import './wallet.css';

const eventDateTime = dateFormatter({
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const savedDate = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

type Loaded = { ticket: Ticket; offlineSavedAt?: string };

export function TicketDetailPage() {
  const { user } = useAuth();
  const { ticketId = '' } = useParams();
  return user ? (
    <TicketDetail key={user.id + ':' + ticketId} userId={user.id} ticketId={ticketId} />
  ) : null;
}

function TicketDetail({ userId, ticketId }: { userId: string; ticketId: string }) {
  const { t } = useTranslation();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failure, setFailure] = useState<'notFound' | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [concert, setConcert] = useState<EventView | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const passColumn = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getTicket(ticketId, signal)
      .then((ticket) => {
        if (signal.aborted) return;
        if (ticket.status === 'VALID') saveOfflineTicket(userId, ticket);
        else removeOfflineTicket(userId, ticket.id);
        setLoaded({ ticket });
        setFailure(null);
      })
      .catch((error) => {
        if (signal.aborted || isRequestCanceled(error)) return;
        const status = error instanceof ApiClientError ? error.status : 0;
        if (status === 404 || status === 403) {
          removeOfflineTicket(userId, ticketId);
          setFailure('notFound');
          return;
        }
        const copy = loadOfflineTicket(userId, ticketId);
        if (copy) setLoaded({ ticket: copy.ticket, offlineSavedAt: copy.savedAt });
        else setFailure('error');
      });
    return () => controller.abort();
  }, [ticketId, userId, attempt]);

  const ticket = loaded?.ticket;
  useEffect(() => {
    if (!ticket || hasPerformanceDetails(ticket)) return;
    const controller = new AbortController();
    loadConcertView(ticket.concertId, controller.signal)
      .then((view) => !controller.signal.aborted && setConcert(view))
      .catch(() => undefined);
    return () => controller.abort();
  }, [ticket]);

  const retry = useCallback(() => {
    setFailure(null);
    setLoaded(null);
    setAttempt((value) => value + 1);
  }, []);

  const backLink = { to: '/my-tickets', label: t('customer:ticketDetail_back') };

  if (failure) {
    return (
      <div className="wl-page" data-width="pass">
        <WalletHeader back={backLink} title={t('wallet:ticket_pageTitle')} />
        <BuyerState
          tone={failure === 'error' ? 'error' : 'empty'}
          title={t(
            failure === 'error'
              ? 'customer:ticketDetail_loadErrorTitle'
              : 'customer:ticketDetail_notFoundTitle',
          )}
          actions={
            failure === 'error' ? (
              <Button icon={<RefreshCw size={17} aria-hidden="true" />} onClick={retry}>
                {t('customer:myTicketsPage_thuLai')}
              </Button>
            ) : (
              <ButtonLink variant="primary" to="/my-tickets">
                {t('customer:ticketDetail_back')}
              </ButtonLink>
            )
          }
        >
          {t(
            failure === 'error'
              ? 'customer:ticketDetail_loadErrorBody'
              : 'customer:ticketDetail_notFoundBody',
          )}
        </BuyerState>
      </div>
    );
  }

  if (!loaded || !ticket) {
    return (
      <div className="wl-page" data-width="pass">
        <WalletHeader back={backLink} title={t('wallet:ticket_pageTitle')} />
        <DetailSkeleton rows={4} label={t('customer:myTicketsPage_dangTaiVe')} />
      </div>
    );
  }

  const event = ticketView(ticket, concert);
  const name = concertTitle(event);
  const startsAt = Date.parse(event.date);
  const hasDate = Number.isFinite(startsAt);
  const seat = seatDescription(ticket);
  const valid = ticket.status === 'VALID';

  function addToCalendar() {
    const ics = buildIcs({
      uid: ticket!.id,
      title: name,
      start: event.date,
      venue: event.venue,
      description: [ticket!.ticketTypeName, seat].filter(Boolean).join(' · '),
    });
    if (ics) downloadIcs(`${name.replace(/[^\p{L}\p{N}]+/gu, '-')}.ics`, ics);
  }

  return (
    <div className="wl-page" data-width="pass">
      <Link className="aud-back-link wl-back" to={backLink.to}>
        <ArrowLeft size={18} aria-hidden="true" />
        {backLink.label}
      </Link>

      {!loaded.offlineSavedAt ? <DisruptionBanners concertId={ticket.concertId} /> : null}

      {loaded.offlineSavedAt ? (
        <Callout
          tone="warning"
          role="status"
          title={t('customer:ticketDetail_offlineCopy')}
          description={t('customer:ticketDetail_offlineBody', {
            date: savedDate.format(new Date(loaded.offlineSavedAt)),
          })}
          actions={
            <Button icon={<RefreshCw size={17} aria-hidden="true" />} onClick={retry}>
              {t('customer:myTicketsPage_thuLai')}
            </Button>
          }
        />
      ) : null}

      <div className="wl-stack" ref={passColumn}>
        <WalletPass
          kicker={ticket.ticketTypeName}
          title={name}
          status={{
            label: t(ticketStatusKeys[ticket.status]),
            tone: ticketStatusTones[ticket.status],
          }}
          seat={{ section: ticket.sectionLabel, row: ticket.rowLabel, seat: ticket.seatLabel }}
          seatLabels={{
            section: t('customer:ticketDetail_section'),
            row: t('customer:ticketDetail_row'),
            seat: t('customer:ticketDetail_seat'),
          }}
          qr={
            valid ? (
              <QRCodeSVG
                className="wl-qr"
                value={ticket.qrCode}
                size={280}
                level="M"
                marginSize={2}
                bgColor="transparent"
                fgColor="currentColor"
                role="img"
                title={t('customer:myTicketsPage_ticketQrCodeFor', { arg1: name })}
              />
            ) : (
              <p className="wl-qr-unavailable">{t('customer:myTicketsPage_qrUnavailable')}</p>
            )
          }
          caption={valid ? t('wallet:ticket_qrCaption') : undefined}
          codeLabel={t('customer:myTicketsPage_maVe')}
          code={ticket.referenceCode || ticket.id}
          when={
            hasDate || event.venue ? (
              <>
                {hasDate ? (
                  <time dateTime={event.date}>{eventDateTime.format(startsAt)}</time>
                ) : null}
                {hasDate && event.venue ? ' · ' : null}
                {event.venue}
              </>
            ) : undefined
          }
          actions={
            <>
              {valid ? (
                <Button
                  variant="primary"
                  data-fullscreen=""
                  icon={<Maximize2 size={18} aria-hidden="true" />}
                  onClick={() => setFullScreen(true)}
                >
                  {t('customer:ticketDetail_fullScreen')}
                </Button>
              ) : null}
              {hasDate ? (
                <Button
                  icon={<CalendarPlus size={18} aria-hidden="true" />}
                  onClick={addToCalendar}
                >
                  {t('customer:ticketDetail_addToCalendar')}
                </Button>
              ) : null}
            </>
          }
        />
        {valid && !loaded.offlineSavedAt ? (
          <p className="wl-meta">
            <span>
              <CloudOff size={16} aria-hidden="true" />
              {t('customer:ticketDetail_savedOffline')}
            </span>
          </p>
        ) : null}
      </div>

      {!loaded.offlineSavedAt ? <TicketTransferPanel ticketId={ticket.id} /> : null}

      <Card title={t('wallet:ticket_details')}>
        <DescriptionList
          columns={1}
          items={[
            {
              label: t('customer:myTicketsPage_eventDate'),
              hidden: !hasDate,
              value: hasDate ? (
                <time dateTime={event.date}>{eventDateTime.format(startsAt)}</time>
              ) : null,
            },
            { label: t('customer:myTicketsPage_venue'), hidden: !event.venue, value: event.venue },
            { label: t('customer:ticketDetail_ticketType'), value: ticket.ticketTypeName },
            {
              label: t('customer:myTicketsPage_issued'),
              value: (
                <time dateTime={ticket.issuedAt}>
                  {savedDate.format(new Date(ticket.issuedAt))}
                </time>
              ),
            },
          ]}
        />
      </Card>

      {valid ? (
        <Card title={t('customer:ticketDetail_entryTitle')}>
          <ol className="wl-steps-list">
            <li>{t('customer:ticketDetail_entryStep1')}</li>
            <li>{t('customer:ticketDetail_entryStep2')}</li>
            <li>{t('customer:ticketDetail_entryStep3')}</li>
          </ol>
        </Card>
      ) : null}

      {fullScreen && valid ? (
        <FullScreenQr
          ticket={ticket}
          title={name}
          onClose={() => {
            setFullScreen(false);
            queueMicrotask(() =>
              passColumn.current?.querySelector<HTMLElement>('[data-fullscreen]')?.focus(),
            );
          }}
        />
      ) : null}
    </div>
  );
}

type WakeLockSentinelLike = { release: () => Promise<void> };

function FullScreenQr({
  ticket,
  title,
  onClose,
}: {
  ticket: Ticket;
  title: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const close = useRef<HTMLButtonElement>(null);
  useModalScrollLock();

  useEffect(() => {
    close.current?.focus();
    let lock: WakeLockSentinelLike | undefined;
    let released = false;
    const wakeLock = (
      navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      }
    ).wakeLock;
    wakeLock
      ?.request('screen')
      .then((sentinel) => {
        if (released) void sentinel.release();
        else lock = sentinel;
      })
      .catch(() => undefined);
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        event.preventDefault();
        close.current?.focus();
      }
    }
    document.addEventListener('keydown', onKey);
    return () => {
      released = true;
      document.removeEventListener('keydown', onKey);
      void lock?.release();
    };
  }, [onClose]);

  return (
    <div
      className="wl-fullscreen"
      role="dialog"
      aria-modal="true"
      aria-label={t('customer:ticketDetail_fullScreenLabel', { name: title })}
    >
      <Button
        ref={close}
        className="wl-fullscreen-close"
        icon={<X size={20} aria-hidden="true" />}
        onClick={onClose}
      >
        {t('customer:ticketDetail_closeFullScreen')}
      </Button>
      <QRCodeSVG
        className="wl-fullscreen-qr"
        value={ticket.qrCode}
        size={640}
        level="M"
        marginSize={4}
        bgColor="transparent"
        fgColor="currentColor"
        role="img"
        title={t('customer:myTicketsPage_ticketQrCodeFor', { arg1: title })}
      />
      <p>{t('customer:ticketDetail_fullScreenHint')}</p>
    </div>
  );
}
