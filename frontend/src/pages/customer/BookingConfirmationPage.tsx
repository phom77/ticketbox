import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, CalendarDays, CalendarPlus, MapPin } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { getMyOrders, getOrder, type Order } from '../../api/orders';
import { getMyTickets, type Ticket } from '../../api/tickets';
import {
  Button,
  ButtonLink,
  Callout,
  Card,
  TicketPass,
  type BadgeTone,
} from '../../components/audience';
import { buildIcs, downloadIcs } from '../../features/ticket/calendar';
import { dateFormatter, formatMoney } from '../../data/formatters';
import { useAuth } from '../../features/auth/AuthContext';
import { concertTitle } from '../../features/concert/concertText';
import {
  hasPerformanceDetails,
  loadConcertView,
  orderView,
  type EventView,
} from '../../features/event/eventView';
import { useOrderPoster } from '../../features/performance/useOrderPoster';
import { confirmationPath, resolveOrderOutcome } from '../../features/ticket/orderOutcome';
import { ticketsForOrder } from '../../features/ticket/orderTickets';
import { BookingHeader } from './BookingHeader';
import { CheckoutEventTime, CheckoutStatusPanel } from './CheckoutDetails';
import './PurchaseCheckout.css';

type LegacyConfirmationState = { orderId?: string; order?: Pick<Order, 'id'> };

/** The previous `/booking-confirmation` route: its order id moves to the deep-linkable route. */
export function BookingConfirmationPage() {
  const state = useLocation().state as LegacyConfirmationState | null;
  const orderId = state?.orderId ?? state?.order?.id;
  if (typeof orderId !== 'string' || !orderId) return <UnconfirmedOrder />;
  return <Navigate to={confirmationPath(orderId)} replace />;
}

export function OrderConfirmationPage() {
  const { user } = useAuth();
  const { orderId } = useParams();
  if (!user || !orderId) return <UnconfirmedOrder />;
  return <VerifyConfirmation key={user.id + ':' + orderId} orderId={orderId} />;
}

function VerifyConfirmation({ orderId }: { orderId: string }) {
  const { t } = useTranslation();
  const [order, setOrder] = useState<Order | null>();

  useEffect(() => {
    const controller = new AbortController();
    void getOrder(orderId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setOrder(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setOrder(null);
      });
    return () => controller.abort();
  }, [orderId]);

  if (order === undefined) {
    return (
      <CheckoutStatusPanel
        announce
        title={t('customer:orderOutcome_verifyingOrderTitle')}
        body={t('customer:orderOutcome_verifyingOrderBody')}
      >
        <ButtonLink to="/account/orders">{t('customer:orderOutcome_viewOrderHistory')}</ButtonLink>
      </CheckoutStatusPanel>
    );
  }

  // The confirmation reads no payment status: an unpaid order is unconfirmed here.
  const outcome = order?.id === orderId ? resolveOrderOutcome(order, null).kind : null;
  if (!order || outcome !== 'paid')
    return <UnconfirmedOrder expired={outcome === 'expired' || outcome === 'expiredPending'} />;
  return <ConfirmedOrder order={order} />;
}

function UnconfirmedOrder({ expired }: { expired?: boolean }) {
  const { t } = useTranslation();
  return (
    <CheckoutStatusPanel
      tone={expired ? 'warning' : 'neutral'}
      title={t(
        expired ? 'customer:orderOutcome_expiredTitle' : 'customer:orderOutcome_unconfirmedTitle',
      )}
      body={t('customer:orderOutcome_checkHistoryBody')}
    >
      <ButtonLink variant="primary" to="/account/orders">
        {t('customer:orderOutcome_viewOrderHistory')}
      </ButtonLink>
    </CheckoutStatusPanel>
  );
}

type TicketsState =
  | { status: 'loading' }
  | { status: 'ready'; tickets: Ticket[] }
  | { status: 'pending' }
  | { status: 'ambiguous' }
  | { status: 'error' };

const ticketAttempts = 6;
const ticketIntervalMs = 3_000;

/** Tickets are issued asynchronously after payment, so an empty list is retried briefly. */
function useIssuedTickets(order: Order) {
  const [state, setState] = useState<TicketsState>({ status: 'loading' });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    setState({ status: 'loading' });

    async function load(attempt: number) {
      try {
        const [tickets, orders] = await Promise.all([
          getMyTickets(controller.signal),
          getMyOrders(controller.signal),
        ]);
        if (controller.signal.aborted) return;
        const issued = ticketsForOrder(order, tickets, orders);
        if (!issued) {
          setState({ status: 'ambiguous' });
        } else if (issued.length) {
          setState({ status: 'ready', tickets: issued });
        } else if (attempt + 1 >= ticketAttempts) {
          setState({ status: 'pending' });
        } else {
          timer = window.setTimeout(() => void load(attempt + 1), ticketIntervalMs);
        }
      } catch {
        if (!controller.signal.aborted) setState({ status: 'error' });
      }
    }

    void load(0);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [order, reload]);

  return { state, retry: () => setReload((value) => value + 1) };
}

const maxTicketPreviews = 4;
const dateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });

const ticketStatusTone: Record<string, { label: string; tone: BadgeTone }> = {
  VALID: { label: 'customer:myTicketsPage_conHieuLuc', tone: 'success' },
  USED: { label: 'customer:myTicketsPage_daDung', tone: 'neutral' },
  CANCELLED: { label: 'customer:myTicketsPage_daHuy', tone: 'danger' },
  TRANSFERRED: { label: 'customer:myTicketsPage_daChuyen', tone: 'neutral' },
};

function TicketPreviews({ order, view }: { order: Order; view: EventView }) {
  const { t } = useTranslation();
  const { state, retry } = useIssuedTickets(order);

  if (state.status === 'loading')
    return (
      <div className="bc-skeleton" role="status">
        <span className="sr-only">{t('customer:confirm2_ticketsLoading')}</span>
      </div>
    );
  if (state.status === 'pending')
    return (
      <Callout
        tone="info"
        role="status"
        title={t('purchase:confirmIssuingTitle')}
        description={t('customer:confirm2_ticketsPending')}
        actions={
          <ButtonLink to="/my-tickets">
            {t('customer:bookingConfirmationPage_xemVeCuaToi')}
          </ButtonLink>
        }
      />
    );
  if (state.status === 'ambiguous')
    return (
      <Callout
        tone="info"
        title={t('purchase:confirmSeveralTitle')}
        description={t('customer:confirm2_ticketsInMyTickets')}
        actions={
          <ButtonLink variant="primary" to="/my-tickets">
            {t('customer:bookingConfirmationPage_xemVeCuaToi')}
          </ButtonLink>
        }
      />
    );
  if (state.status === 'error')
    return (
      <Callout
        tone="danger"
        role="alert"
        title={t('purchase:confirmTicketsErrorTitle')}
        description={t('customer:confirm2_ticketsError')}
        actions={<Button onClick={retry}>{t('customer:confirm2_ticketsRetry')}</Button>}
      />
    );

  const shown = state.tickets.slice(0, maxTicketPreviews);
  const hidden = state.tickets.length - shown.length;
  const when = Number.isFinite(Date.parse(view.date)) ? dateTime.format(new Date(view.date)) : '';
  return (
    <>
      <ul className="bc-tickets">
        {shown.map((ticket) => {
          const status = ticketStatusTone[ticket.status] ?? ticketStatusTone.VALID;
          return (
            <li key={ticket.id}>
              <TicketPass
                headingLevel={3}
                eventTitle={concertTitle(view)}
                date={when || ticket.ticketTypeName}
                venue={view.venue || ticket.ticketTypeName}
                seat={{
                  section: ticket.sectionLabel,
                  row: ticket.rowLabel,
                  seat: ticket.seatLabel,
                }}
                seatLabels={{
                  section: t('customer:ticketDetail_section'),
                  row: t('customer:ticketDetail_row'),
                  seat: t('customer:ticketDetail_seat'),
                }}
                referenceLabel={t('customer:myTicketsPage_maVe')}
                referenceCode={ticket.referenceCode ?? ticket.id.slice(0, 8).toUpperCase()}
                status={{ label: t(status.label), tone: status.tone }}
                qrCaption={t('customer:myTicketsPage_xuatTrinhTaiCong')}
                qr={
                  <QRCodeSVG
                    value={ticket.qrCode}
                    size={160}
                    level="M"
                    marginSize={0}
                    bgColor="transparent"
                    fgColor="currentColor"
                    role="img"
                    title={t('customer:confirm2_qrFor', {
                      name: [
                        ticket.ticketTypeName,
                        ticket.seatLabel,
                        ticket.referenceCode ?? ticket.id.slice(0, 8).toUpperCase(),
                      ]
                        .filter(Boolean)
                        .join(' · '),
                    })}
                  />
                }
              />
            </li>
          );
        })}
      </ul>
      {hidden > 0 && (
        <p className="co-note">
          {t('customer:confirm2_ticketMore', { number: hidden })}{' '}
          <Link to="/my-tickets">{t('customer:bookingConfirmationPage_xemVeCuaToi')}</Link>
        </p>
      )}
    </>
  );
}

function ConfirmedOrder({ order }: { order: Order }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [concert, setConcert] = useState<EventView | null>(null);
  const needsCatalog = !hasPerformanceDetails(order);

  useEffect(() => {
    if (!needsCatalog) return;
    const controller = new AbortController();
    void loadConcertView(order.concertId, controller.signal)
      .then((view) => {
        if (!controller.signal.aborted) setConcert(view);
      })
      .catch(() => {
        // The order summary is available without Catalog enrichment.
      });
    return () => controller.abort();
  }, [needsCatalog, order.concertId]);

  const view = orderView(order, concert);
  const eventTitle = concertTitle(view);
  const poster = useOrderPoster(order, view.image);
  const directions = view.venue
    ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(view.venue)
    : null;
  const hasDate = Number.isFinite(Date.parse(view.date));

  function addToCalendar() {
    const ics = buildIcs({
      uid: order.id,
      title: eventTitle,
      start: view.date,
      venue: view.venue || undefined,
    });
    if (ics) downloadIcs(`${eventTitle.replace(/[^\p{L}\p{N}]+/gu, '-')}.ics`, ics);
  }

  const total = formatMoney(order.totalAmount, order.currency);
  return (
    <section className="bc-page" aria-labelledby="booking-confirmation-title">
      <BookingHeader variant="title" titleAs="p" title={t('purchase:orderConfirmedTitle')} />
      <div className="bc-hero">
        <span className="bc-hero-icon" aria-hidden="true">
          <BadgeCheck />
        </span>
        <div className="bc-hero-text">
          {order.referenceCode ? (
            <p className="bc-order aud-mono-md">
              {t('purchase:confirmOrderLabel', { reference: order.referenceCode })}
            </p>
          ) : null}
          <h1 id="booking-confirmation-title" className="bc-title">
            {t('purchase:confirmGoingTo', { event: eventTitle })}
          </h1>
          <p className="bc-lead">
            {t('customer:bookingConfirmationPage_thanhToanDaDuocXacNhanBan')}
            {user?.email ? (
              <>
                {' '}
                {t('purchase:confirmSentToLabel')} <strong>{user.email}</strong>.
              </>
            ) : null}
          </p>
        </div>
        <ButtonLink variant="primary" to="/my-tickets">
          {t('customer:bookingConfirmationPage_xemVeCuaToi')}
        </ButtonLink>
      </div>

      <div className="bc-grid">
        <div className="bc-side">
          <section className="bc-event" aria-label={eventTitle}>
            {poster ? <img className="bc-event-poster" src={poster} alt="" /> : null}
            <div className="bc-event-body">
              <h2 className="bc-event-title">{eventTitle}</h2>
              <ul className="bc-event-facts">
                {hasDate && (
                  <li>
                    <CalendarDays size={18} aria-hidden="true" />
                    <span>
                      <span className="sr-only">{t('purchase:confirmDate')}: </span>
                      <CheckoutEventTime date={view.date || undefined} />
                    </span>
                  </li>
                )}
                {view.venue && (
                  <li>
                    <MapPin size={18} aria-hidden="true" />
                    <span>
                      <span className="sr-only">{t('purchase:confirmVenue')}: </span>
                      {view.venue}
                    </span>
                  </li>
                )}
              </ul>
              <div className="bc-links">
                {hasDate && (
                  <Button
                    icon={<CalendarPlus size={18} aria-hidden="true" />}
                    onClick={addToCalendar}
                  >
                    {t('customer:ticketDetail_addToCalendar')}
                  </Button>
                )}
                <ButtonLink to={`/account/orders/${encodeURIComponent(order.id)}`}>
                  {t('customer:confirm2_orderDetails')}
                </ButtonLink>
                {directions && (
                  <a
                    className="aud-button aud-button-secondary"
                    href={directions}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <MapPin size={18} aria-hidden="true" />
                    <span>{t('customer:confirm2_directions')}</span>
                  </a>
                )}
              </div>
            </div>
          </section>
          <Card title={t('customer:confirm2_whatsNext')}>
            <ul className="bc-next">
              <li>{t('customer:confirm2_next1')}</li>
              <li>{t('customer:confirm2_next2')}</li>
              <li>{t('customer:confirm2_next3')}</li>
            </ul>
          </Card>
        </div>

        <section className="bc-main bc-tickets-card" aria-labelledby="confirmed-tickets-title">
          <h2 id="confirmed-tickets-title" className="bc-heading">
            {t('customer:confirm2_ticketsTitle')}
          </h2>
          <TicketPreviews order={order} view={view} />
          <p className="bc-total">
            <span>{t('purchase:confirmTotalPaid')}</span>
            <strong>{total}</strong>
          </p>
          <p className="bc-total-note">{t('shared:price_feesIncluded')}</p>
        </section>
      </div>
    </section>
  );
}
