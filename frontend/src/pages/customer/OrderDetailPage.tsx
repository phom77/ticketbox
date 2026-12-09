import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { ApiClientError, isRequestCanceled } from '../../api/client';
import { getOrder, getPaymentStatus, type Order, type PaymentProvider } from '../../api/orders';
import { BuyerState } from '../../components/feedback/BuyerState';
import { DetailSkeleton } from '../../components/feedback/Skeleton';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  DescriptionList,
  PageHeader,
  Timeline,
  type TimelineItem,
} from '../../components/ui';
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
import { useEventPosters } from '../../features/event/useEventPosters';
import { seatDescription } from '../../features/performance/checkoutPresentation';
import { OrderTransfers } from './OrderTransfers';
import { RefundRequestPanel } from './RefundRequestPanel';
import { Poster } from './WalletParts';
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
  const posterFor = useEventPosters([order?.eventId ?? order?.concertId]);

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
        <PageHeader back={backLink} title={t('customer:account_orderTitle')} />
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
        <PageHeader back={backLink} title={t('customer:account_orderTitle')} />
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

  return (
    <div className="wl-page">
      <PageHeader
        back={backLink}
        title={t('customer:account_orderTitle')}
        description={
          order.referenceCode
            ? `${t('customer:profilePage_order')} ${order.referenceCode}`
            : undefined
        }
        badges={<Badge tone={orderStatusTones[status]}>{t(orderStatusKeys[status])}</Badge>}
        actions={
          <div className="wl-actions wl-noprint">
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
              <Button
                icon={<Printer size={18} aria-hidden="true" />}
                onClick={() => window.print()}
              >
                {t('customer:account_printReceipt')}
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="wl-order-detail-layout">
        <div className="wl-order-detail-main">
          <Card>
            <div className="wl-stack">
              <div className="wl-receipt-head">
                <Poster
                  src={view.image ?? posterFor(order.eventId ?? order.concertId)}
                  title={view.title}
                />
                <h2 className="wl-group-title">{view.title}</h2>
              </div>
              <DescriptionList
                items={[
                  {
                    label: t('customer:account_eventDate'),
                    hidden: !Number.isFinite(startsAt),
                    value: Number.isFinite(startsAt) ? (
                      <time dateTime={view.date}>{dateTime.format(startsAt)}</time>
                    ) : null,
                  },
                  { label: t('customer:account_venue'), hidden: !view.venue, value: view.venue },
                  {
                    label: t('customer:profilePage_orderDate'),
                    value: (
                      <time dateTime={order.createdAt}>
                        {dateTime.format(new Date(order.createdAt))}
                      </time>
                    ),
                  },
                  {
                    label: t('wallet:order_paidAt'),
                    hidden: !paidAt,
                    value: paidAt ? (
                      <time dateTime={paidAt}>{dateTime.format(new Date(paidAt))}</time>
                    ) : null,
                  },
                  {
                    label: t('customer:account_paymentMethod'),
                    hidden: !method,
                    value: method ? t(providerLabels[method]) : null,
                  },
                ]}
              />

              <h3 className="wl-heading">{t('customer:account_items', { count: quantity })}</h3>
              <ul className="wl-lines">
                {order.items.map((item) => (
                  <li key={item.id ?? item.ticketTypeId}>
                    <span>
                      {item.ticketTypeName} × {item.quantity}
                      {seatDescription(item) ? <small>{seatDescription(item)}</small> : null}
                    </span>
                    <span>
                      {formatPrice(item.subtotal ?? item.unitPrice * item.quantity, order.currency)}
                    </span>
                  </li>
                ))}
              </ul>
              {status === 'PAID' ? <OrderTransfers orderId={order.id} /> : null}
              <div className="wl-total">
                <span>{t('customer:profilePage_orderTotal')}</span>
                <strong>{formatPrice(order.totalAmount, order.currency)}</strong>
              </div>
              <p className="wl-muted">{t('shared:price_feesIncluded')}</p>
            </div>
          </Card>

          {receipt ? <RefundRequestPanel orderId={order.id} concertId={order.concertId} /> : null}
        </div>

        <Card className="wl-noprint" title={t('customer:account_timeline')}>
          <Timeline items={timeline} label={t('customer:account_timeline')} />
        </Card>
      </div>
    </div>
  );
}
