import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import { getOrder, getPaymentStatus, type Order, type PaymentProvider } from '../../api/orders';
import { BuyerState } from '../../components/audience';
import { DetailSkeleton } from '../../components/audience';
import { Button, ButtonLink, Card, Timeline, type TimelineItem } from '../../components/audience';
import { dateFormatter } from '../../data/formatters';
import { formatPrice } from '../../features/price/price';
import { useAuth } from '../../features/auth/AuthContext';
import {
  buildOrderTimeline,
  displayedOrderStatus,
  orderDeadline,
  orderStatusKeys,
  orderStatusTones,
  seatSummary,
} from '../../features/account/orders';
import { orderView } from '../../features/event/eventView';
import { seatDescription } from '../../features/performance/checkoutPresentation';
import { OrderTransfers } from './OrderTransfers';
import { RefundRequestPanel } from './RefundRequestPanel';
import { StatusTag, WalletHeader } from './WalletParts';
import './wallet.css';

const dateTime = dateFormatter({ dateStyle: 'medium', timeStyle: 'short' });
const providerLabels: Record<PaymentProvider, string> = {
  MOCK: 'customer:account_providerMock',
  MOMO: 'customer:account_providerMomo',
  VNPAY: 'customer:account_providerVnpay',
};
const timelineKeys = {
  created: 'customer:account_timelineCreated',
  awaitingPayment: 'customer:account_timelineAwaiting',
  paid: 'customer:account_timelinePaid',
  ticketsIssued: 'customer:account_timelineTickets',
  expired: 'customer:account_timelineExpired',
  cancelled: 'customer:account_timelineCancelled',
  paymentFailed: 'customer:account_timelineFailed',
  refunded: 'customer:account_timelineRefunded',
} as const;

export function OrderDetailPage() {
  const { user } = useAuth();
  const { orderId = '' } = useParams();
  return user ? <OrderDetail key={user.id + ':' + orderId} orderId={orderId} /> : null;
}

function OrderDetail({ orderId }: { orderId: string }) {
  const { t } = useTranslation();
  const [order, setOrder] = useState<Order | null>(null);
  const [provider, setProvider] = useState<PaymentProvider | null>(null);
  const [failure, setFailure] = useState<'notFound' | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getOrder(orderId, signal)
      .then((loaded) => {
        if (signal.aborted) return;
        setOrder(loaded);
        if (loaded.status !== 'AWAITING_PAYMENT') {
          getPaymentStatus(orderId, signal)
            .then((status) => !signal.aborted && setProvider(status.provider))
            .catch(() => undefined);
        }
      })
      .catch((error) => {
        if (signal.aborted || isRequestCanceled(error)) return;
        const status = error instanceof ApiClientError ? error.status : 0;
        setFailure(status === 404 || status === 403 ? 'notFound' : 'error');
      });
    return () => controller.abort();
  }, [orderId, attempt]);

  const backLink = { to: '/account/orders', label: t('customer:account_backToOrders') };

  if (failure) {
    return (
      <div className="wl-page" data-width="narrow">
        <WalletHeader back={backLink} title={t('customer:account_orderTitle')} />
        <BuyerState
          tone={failure === 'error' ? 'error' : 'empty'}
          title={t(
            failure === 'error'
              ? 'customer:account_orderErrorTitle'
              : 'customer:account_orderNotFoundTitle',
          )}
          actions={
            failure === 'error' ? (
              <Button
                onClick={() => {
                  setFailure(null);
                  setAttempt((value) => value + 1);
                }}
              >
                {t('customer:profilePage_thuLai')}
              </Button>
            ) : (
              <ButtonLink variant="primary" to="/account/orders">
                {t('customer:account_backToOrders')}
              </ButtonLink>
            )
          }
        >
          {t(
            failure === 'error'
              ? 'customer:account_orderErrorBody'
              : 'customer:account_orderNotFoundBody',
          )}
        </BuyerState>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="wl-page" data-width="narrow">
        <WalletHeader back={backLink} title={t('customer:account_orderTitle')} />
        <DetailSkeleton rows={4} label={t('customer:account_orderLoading')} />
      </div>
    );
  }

  const status = displayedOrderStatus(order, Date.now());
  const view = orderView(order);
  const startsAt = Date.parse(view.date);
  const steps = buildOrderTimeline(order, status);
  const timeline: TimelineItem[] = steps.map((step) => ({
    id: step.key,
    title: t(timelineKeys[step.key]),
    time: step.at ? dateTime.format(new Date(step.at)) : undefined,
    dateTime: step.at,
    tone: step.state === 'problem' ? 'danger' : step.state === 'current' ? 'warning' : 'success',
  }));
  const { quantity } = seatSummary(order);
  const encoded = encodeURIComponent(order.id);
  const canResume = status === 'AWAITING_PAYMENT' && Number.isFinite(orderDeadline(order));
  const concertParam = order.concertId ? `?concertId=${encodeURIComponent(order.concertId)}` : '';
  const method = order.provider ?? provider;
  const paidAt = order.paidAt && Number.isFinite(Date.parse(order.paidAt)) ? order.paidAt : null;
  const receipt = status === 'PAID' || status === 'REFUNDED';

  const ticketLine = (item: Order['items'][number]) =>
    [item.ticketTypeName, seatDescription(item)].filter(Boolean).join(' · ');
  const venueLine = [
    Number.isFinite(startsAt) ? dateTime.format(startsAt) : null,
    view.venue || null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="wl-page" data-width="narrow">
      <Link className="aud-back-link wl-back" to={backLink.to}>
        <ArrowLeft size={18} aria-hidden="true" />
        {backLink.label}
      </Link>
      <article className="wl-receipt" aria-labelledby="order-receipt-title">
        <div className="wl-receipt-head">
          <div>
            {order.referenceCode ? (
              <span className="wl-mono">
                {t('customer:profilePage_order')} {order.referenceCode}
              </span>
            ) : null}
            <h1 id="order-receipt-title">{view.title}</h1>
            {venueLine ? (
              <p className="wl-meta">
                {Number.isFinite(startsAt) ? (
                  <time dateTime={view.date}>{venueLine}</time>
                ) : (
                  venueLine
                )}
              </p>
            ) : null}
          </div>
          <StatusTag tone={orderStatusTones[status]}>
            {t(orderStatusKeys[status])}
            {method ? (
              <>
                {' · '}
                <span>{t(providerLabels[method])}</span>
              </>
            ) : null}
          </StatusTag>
        </div>

        <dl className="wl-receipt-pay">
          <div>
            <dt>{t('customer:profilePage_orderDate')}</dt>
            <dd>
              <time dateTime={order.createdAt}>{dateTime.format(new Date(order.createdAt))}</time>
            </dd>
          </div>
          {paidAt ? (
            <div>
              <dt>{t('wallet:order_paidAt')}</dt>
              <dd>
                <time dateTime={paidAt}>{dateTime.format(new Date(paidAt))}</time>
              </dd>
            </div>
          ) : null}
        </dl>

        <section className="wl-stack" aria-labelledby="order-items-title">
          <h2 className="wl-heading" id="order-items-title">
            {t('customer:account_items', { count: quantity })}
          </h2>
          <ul className="wl-lines">
            {order.items.map((item) => (
              <li key={item.id ?? item.ticketTypeId}>
                <span>
                  {ticketLine(item)} × {item.quantity}
                </span>
                <span>
                  {formatPrice(item.subtotal ?? item.unitPrice * item.quantity, order.currency)}
                </span>
              </li>
            ))}
          </ul>
        </section>
        {status === 'PAID' ? <OrderTransfers orderId={order.id} /> : null}
        <div className="wl-stack">
          <div className="wl-total">
            <span>{t('customer:profilePage_orderTotal')}</span>
            <strong>{formatPrice(order.totalAmount, order.currency)}</strong>
          </div>
          <p className="wl-muted">{t('shared:price_feesIncluded')}</p>
        </div>

        <div className="wl-receipt-foot wl-noprint">
          {canResume ? (
            <ButtonLink variant="primary" to={`/checkout?orderId=${encoded}`}>
              {t('customer:profilePage_tiepTucThanhToan')}
            </ButtonLink>
          ) : null}
          {status === 'PAID' ? (
            <ButtonLink variant="primary" to={`/my-tickets${concertParam}`}>
              {t('customer:myTicketsPage_myTickets')}
            </ButtonLink>
          ) : null}
          {!canResume && (status === 'AWAITING_PAYMENT' || status === 'EXPIRED') ? (
            <ButtonLink to={`/payment/result?orderId=${encoded}`}>
              {t('customer:profilePage_checkPayment')}
            </ButtonLink>
          ) : null}
          {receipt ? (
            <Button icon={<Printer size={18} aria-hidden="true" />} onClick={() => window.print()}>
              {t('customer:account_printReceipt')}
            </Button>
          ) : null}
        </div>
      </article>

      {receipt ? <RefundRequestPanel orderId={order.id} concertId={order.concertId} /> : null}

      <Card className="wl-noprint" title={t('customer:account_timeline')}>
        <Timeline items={timeline} label={t('customer:account_timeline')} />
      </Card>
    </div>
  );
}
