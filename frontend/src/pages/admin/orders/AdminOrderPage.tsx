import { Mail } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  getAdminOrderDetail,
  getAdminOrderTimeline,
  getAdminUser,
  getOrderSupportSection,
  resendOrderTickets,
  retryAdminNotification,
  type OrderSupportDetails,
} from '../../../api/admin';
import { ApiClientError } from '../../../api/client';
import { useToast } from '../../../components/feedback/toast-context';
import {
  Button,
  Callout,
  Card,
  CopyableId,
  DataTable,
  DescriptionList,
  Dialog,
  Field,
  KeyValueList,
  Page,
  PageHeader,
  TextArea,
  Timeline,
  type DataTableColumn,
} from '../../../components/ui';
import { formatMoney } from '../../../data/formatters';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { paymentProviderLabel } from '../../../features/format/adminLabels';
import { OrderRefundActions } from '../OrderRefundActions';
import { AdminTicketsTable } from './AdminTicketsTable';
import { DeliveryBadge, OrderStatusBadge, PaymentStateBadge } from './orderLabels';
import { auditEntries, timelineItems } from './orderTimeline';
import { useAsync } from './useAsync';
import './adminOrdersLayout.css';

type Delivery = OrderSupportDetails['delivery'][number];
type RefundCase = OrderSupportDetails['payment']['cases'][number];

function SectionState({
  state,
  onRetry,
  children,
}: {
  state: { status: 'loading' | 'error' | 'ready' };
  onRetry: () => void;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  if (state.status === 'loading')
    return (
      <p className="admin-order-note" role="status">
        {t('admin-orders:sectionLoading')}
      </p>
    );
  if (state.status === 'error')
    return (
      <Callout
        tone="danger"
        role="alert"
        title={t('admin-orders:sectionFailed')}
        actions={
          <Button size="sm" onClick={onRetry}>
            {t('admin-orders:retry')}
          </Button>
        }
      />
    );
  return <>{children}</>;
}

/** Which of the documented resend failures the response is: 429 too soon, 409 unavailable or not resendable. */
function resendFailureKey(failure: unknown) {
  if (!(failure instanceof ApiClientError)) return 'resendFailed';
  if (failure.status === 429) return 'resendTooSoon';
  if (failure.status === 409) {
    const text = `${failure.message} ${JSON.stringify(failure.details ?? '')}`
      .toUpperCase()
      .replace(/[^A-Z]/g, '');
    return text.includes('NOTIFICATIONSUNAVAILABLE') ? 'resendUnavailable' : 'resendNotResendable';
  }
  return 'resendFailed';
}

function ResendTicketsDialog({
  orderId,
  onClose,
  onSent,
}: {
  orderId: string;
  onClose: () => void;
  onSent: () => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (busy || !reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await resendOrderTickets(orderId, reason.trim());
      onSent();
    } catch (failure) {
      setError(t(`admin-orders:${resendFailureKey(failure)}`));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={t('admin-orders:resendTitle')}
      description={t('admin-orders:resendBody')}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t('admin-orders:resendCancel')}
          </Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!reason.trim()}
            onClick={() => void send()}
          >
            {t('admin-orders:resendConfirm')}
          </Button>
        </>
      }
    >
      <div className="admin-order-stack">
        <Field
          label={t('admin-orders:resendReason')}
          hint={t('admin-orders:resendReasonHint')}
          required
        >
          <TextArea
            data-autofocus=""
            value={reason}
            maxLength={500}
            rows={3}
            placeholder={t('admin-orders:resendReasonPlaceholder')}
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        {error ? <Callout tone="danger" role="alert" title={error} /> : null}
      </div>
    </Dialog>
  );
}

/** One order: summary, items, tickets, payment and refunds, email delivery, timeline and audit log. */
export function AdminOrderPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const list = params.get('list');
  const [resending, setResending] = useState(false);
  const back = {
    to: `/admin/orders${list ? `?${list}` : ''}`,
    label: t('admin-orders:backToOrders'),
  };

  const order = useAsync((signal) => getAdminOrderDetail(id, 'admin', signal), [id]);
  const buyerId = order.state.status === 'ready' ? order.state.data.buyerId : null;
  const buyer = useAsync(
    (signal) => (buyerId ? getAdminUser(buyerId, signal) : Promise.resolve(null)),
    [buyerId],
  );
  const payment = useAsync(
    (signal) => getOrderSupportSection(id, 'payment', 'admin', signal),
    [id],
  );
  const tickets = useAsync(
    (signal) => getOrderSupportSection(id, 'tickets', 'admin', signal),
    [id],
  );
  const delivery = useAsync(
    (signal) => getOrderSupportSection(id, 'delivery', 'admin', signal),
    [id],
  );
  const timeline = useAsync((signal) => getAdminOrderTimeline(id, signal), [id]);

  if (order.state.status === 'loading') {
    return (
      <Page>
        <PageHeader title={t('admin-orders:pageTitleLoading')} back={back} />
        <p className="admin-order-note" role="status">
          {t('admin-orders:sectionLoading')}
        </p>
      </Page>
    );
  }
  if (order.state.status === 'error') {
    const missing =
      order.state.error instanceof ApiClientError &&
      (order.state.error.status === 404 || order.state.error.status === 400);
    return (
      <Page>
        <PageHeader title={t('admin-orders:pageTitleLoading')} back={back} />
        <Callout
          tone="danger"
          role="alert"
          title={missing ? t('admin-orders:notFound') : t('admin-orders:orderFailed')}
          actions={
            missing ? undefined : (
              <Button size="sm" onClick={order.reload}>
                {t('admin-orders:retry')}
              </Button>
            )
          }
        />
      </Page>
    );
  }

  const data = order.state.data;
  const currency = data.currency ?? 'VND';
  const money = (amount: number) => formatMoney(amount, currency);
  const reference = data.referenceCode ?? id;
  const openRefund =
    payment.state.status === 'ready' &&
    payment.state.data.cases.some((item) =>
      ['REQUESTED', 'HOLD_PENDING', 'APPROVED'].includes(item.state),
    );
  const canResend =
    data.status === 'PAID' &&
    tickets.state.status === 'ready' &&
    tickets.state.data.some((ticket) => ticket.status === 'VALID');
  const attempts =
    timeline.state.status === 'ready'
      ? timeline.state.data.filter((entry) => entry.kind === 'PAYMENT_INITIATED').length
      : null;
  const buyerData = buyer.state.status === 'ready' ? buyer.state.data : null;
  const attempt = payment.state.status === 'ready' ? payment.state.data.attempt : null;

  async function retryEmail(item: Delivery) {
    try {
      await retryAdminNotification(item.id);
      toast.success(t('admin-orders:emailRetried'));
      delivery.reload();
      timeline.reload();
    } catch {
      toast.error(t('admin-orders:emailRetryFailed'));
    }
  }

  function reviewRefund() {
    const target = document.getElementById('order-payment');
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target?.focus({ preventScroll: true });
  }

  const itemColumns: DataTableColumn<(typeof data.items)[number]>[] = [
    { key: 'type', header: t('admin-orders:colTicketType'), cell: (item) => item.ticketTypeName },
    {
      key: 'qty',
      header: t('admin-orders:colQuantity'),
      numeric: true,
      cell: (item) => item.quantity,
    },
    {
      key: 'price',
      header: t('admin-orders:colUnitPrice'),
      numeric: true,
      cell: (item) => money(item.unitPrice),
    },
    {
      key: 'subtotal',
      header: t('admin-orders:colSubtotal'),
      numeric: true,
      cell: (item) => money(item.subtotal),
    },
  ];
  const caseColumns: DataTableColumn<RefundCase>[] = [
    {
      key: 'state',
      header: t('admin-orders:colStatus'),
      cell: (item) => <PaymentStateBadge state={item.state} />,
    },
    {
      key: 'amount',
      header: t('admin-orders:colAmount'),
      numeric: true,
      cell: (item) => money(item.amount),
    },
    {
      key: 'ref',
      header: t('admin-orders:colProviderReference'),
      cell: (item) =>
        item.externalReference ? (
          <CopyableId value={item.externalReference} label={t('admin-orders:providerReference')} />
        ) : (
          '—'
        ),
    },
    {
      key: 'at',
      header: t('admin-orders:colRecorded'),
      mono: true,
      cell: (item) => formatAdminDateTime(item.recordedAt),
    },
  ];
  const deliveryColumns: DataTableColumn<Delivery>[] = [
    {
      key: 'status',
      header: t('admin-orders:colStatus'),
      cell: (item) => <DeliveryBadge status={item.status} />,
    },
    {
      key: 'updated',
      header: t('admin-orders:colUpdated'),
      mono: true,
      cell: (item) => formatAdminDateTime(item.updatedAt),
    },
    {
      key: 'retry',
      header: t('admin-orders:colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: (item) =>
        item.status === 'FAILED' ? (
          <Button size="sm" onClick={() => void retryEmail(item)}>
            {t('admin-orders:retryEmail')}
          </Button>
        ) : null,
    },
  ];
  const audit = timeline.state.status === 'ready' ? auditEntries(timeline.state.data) : [];

  return (
    <Page>
      <PageHeader
        variant="entity"
        back={back}
        title={
          <span className="admin-order-title">
            <CopyableId value={reference} label={t('admin-orders:orderReference')} />
          </span>
        }
        description={data.concertTitle}
        meta={
          data.performanceStartsAt
            ? `${formatAdminDateTime(data.performanceStartsAt)}${
                data.performanceVenueName ? ` · ${data.performanceVenueName}` : ''
              }`
            : undefined
        }
        badges={
          <>
            <OrderStatusBadge status={data.status} />
            {attempt ? <PaymentStateBadge state={attempt.state} /> : null}
          </>
        }
        actions={
          <>
            {canResend ? (
              <Button
                icon={<Mail size={16} aria-hidden="true" />}
                onClick={() => setResending(true)}
              >
                {t('admin-orders:resendTickets')}
              </Button>
            ) : null}
            {openRefund ? (
              <Button variant="primary" onClick={reviewRefund}>
                {t('admin-orders:reviewRefund')}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="admin-order-layout">
        <div className="admin-order-main">
          <Card title={t('admin-orders:sectionSummary')}>
            <div className="admin-order-summary">
              <span className="admin-order-total">{money(data.totalAmount)}</span>
            </div>
            <DescriptionList
              items={[
                {
                  label: t('admin-orders:fieldEvent'),
                  value: (
                    <>
                      {data.concertTitle}
                      {data.performanceStartsAt ? (
                        <small className="admin-order-secondary">
                          {formatAdminDateTime(data.performanceStartsAt)}
                          {data.performanceVenueName ? ` · ${data.performanceVenueName}` : ''}
                        </small>
                      ) : null}
                    </>
                  ),
                },
                {
                  label: t('admin-orders:fieldBuyer'),
                  value: !buyerId ? null : buyerData ? (
                    <>
                      {buyerData.fullName}
                      <small className="admin-order-secondary">{buyerData.email}</small>
                      {buyerData.phone ? (
                        <small className="admin-order-secondary">{buyerData.phone}</small>
                      ) : null}
                    </>
                  ) : buyer.state.status === 'loading' ? (
                    t('admin-orders:sectionLoading')
                  ) : (
                    t('admin-orders:buyerUnavailable')
                  ),
                },
                {
                  label: t('admin-orders:fieldCreated'),
                  value: formatAdminDateTime(data.createdAt),
                },
                {
                  label: t('admin-orders:fieldPaid'),
                  value: data.paidAt ? formatAdminDateTime(data.paidAt) : null,
                },
                {
                  label: t('admin-orders:fieldExpires'),
                  value: formatAdminDateTime(data.expiresAt),
                  hidden: data.status !== 'AWAITING_PAYMENT',
                },
                {
                  label: t('admin-orders:fieldOrderId'),
                  value: <CopyableId value={data.id} label={t('admin-orders:orderId')} />,
                },
              ]}
            />
          </Card>

          <Card title={t('admin-orders:sectionItems')} padding="none">
            <DataTable
              caption={t('admin-orders:sectionItems')}
              columns={itemColumns}
              rows={data.items}
              rowKey={(item) => item.id}
            />
          </Card>

          <Card title={t('admin-orders:sectionTickets')} padding="none">
            <SectionState state={tickets.state} onRetry={tickets.reload}>
              {tickets.state.status === 'ready' ? (
                <AdminTicketsTable
                  tickets={tickets.state.data}
                  onChanged={(ticketId, status) => {
                    tickets.update((current) =>
                      current.map((ticket) =>
                        ticket.id === ticketId ? { ...ticket, status } : ticket,
                      ),
                    );
                    timeline.reload();
                  }}
                />
              ) : null}
            </SectionState>
          </Card>

          <Card
            title={t('admin-orders:sectionPayment')}
            id="order-payment"
            tabIndex={-1}
            className="admin-order-anchor"
          >
            <SectionState state={payment.state} onRetry={payment.reload}>
              {payment.state.status === 'ready' ? (
                <div className="admin-order-stack">
                  {payment.state.data.attempt ? (
                    <KeyValueList
                      items={[
                        {
                          label: t('admin-orders:fieldProvider'),
                          value: paymentProviderLabel(payment.state.data.attempt.provider),
                        },
                        {
                          label: t('admin-orders:fieldPaymentState'),
                          value: <PaymentStateBadge state={payment.state.data.attempt.state} />,
                        },
                        {
                          label: t('admin-orders:fieldTransaction'),
                          value: payment.state.data.attempt.transactionId ? (
                            <CopyableId
                              value={payment.state.data.attempt.transactionId}
                              label={t('admin-orders:transactionId')}
                            />
                          ) : null,
                        },
                        {
                          label: t('admin-orders:fieldVerified'),
                          value: payment.state.data.attempt.verifiedAt
                            ? formatAdminDateTime(payment.state.data.attempt.verifiedAt)
                            : null,
                        },
                        {
                          label: t('admin-orders:fieldAttempts'),
                          value: attempts === null ? null : String(attempts),
                        },
                      ]}
                    />
                  ) : (
                    <p className="admin-order-note">{t('admin-orders:noPayment')}</p>
                  )}
                  <Card inset title={t('admin-orders:refundCases')} headingLevel={3}>
                    <DataTable<RefundCase>
                      caption={t('admin-orders:refundCases')}
                      columns={caseColumns}
                      rows={payment.state.data.cases}
                      rowKey={(item) => item.id}
                      empty={<p>{t('admin-orders:noRefundCases')}</p>}
                    />
                  </Card>
                  <OrderRefundActions
                    orderId={id}
                    currency={currency}
                    attempt={payment.state.data.attempt}
                    cases={payment.state.data.cases}
                    onReload={() => {
                      payment.reload();
                      timeline.reload();
                    }}
                    onUpdate={(result) =>
                      payment.update((current) => ({
                        ...current,
                        cases: [
                          {
                            ...result,
                            recordedAt:
                              current.cases.find((item) => item.id === result.id)?.recordedAt ??
                              null,
                          },
                          ...current.cases.filter((item) => item.id !== result.id),
                        ],
                      }))
                    }
                  />
                </div>
              ) : null}
            </SectionState>
          </Card>

          <Card title={t('admin-orders:sectionEmail')} padding="none">
            <SectionState state={delivery.state} onRetry={delivery.reload}>
              {delivery.state.status === 'ready' ? (
                <DataTable<Delivery>
                  caption={t('admin-orders:sectionEmail')}
                  columns={deliveryColumns}
                  rows={delivery.state.data}
                  rowKey={(item) => item.id}
                  empty={<p>{t('admin-orders:noEmail')}</p>}
                />
              ) : null}
            </SectionState>
          </Card>

          <Card
            title={t('admin-orders:sectionAudit')}
            description={t('admin-orders:auditDescription')}
          >
            <SectionState state={timeline.state} onRetry={timeline.reload}>
              {timeline.state.status === 'ready' ? (
                audit.length ? (
                  <Timeline
                    label={t('admin-orders:sectionAudit')}
                    items={timelineItems(audit, currency)}
                  />
                ) : (
                  <p className="admin-order-note">{t('admin-orders:noAudit')}</p>
                )
              ) : null}
            </SectionState>
          </Card>
        </div>

        <aside className="admin-order-aside" aria-label={t('admin-orders:sectionTimeline')}>
          <Card title={t('admin-orders:sectionTimeline')}>
            <SectionState state={timeline.state} onRetry={timeline.reload}>
              {timeline.state.status === 'ready' ? (
                timeline.state.data.length ? (
                  <Timeline
                    label={t('admin-orders:sectionTimeline')}
                    items={timelineItems(timeline.state.data, currency)}
                  />
                ) : (
                  <p className="admin-order-note">{t('admin-orders:noTimeline')}</p>
                )
              ) : null}
            </SectionState>
          </Card>
        </aside>
      </div>
      {resending ? (
        <ResendTicketsDialog
          orderId={id}
          onClose={() => setResending(false)}
          onSent={() => {
            setResending(false);
            toast.success(t('admin-orders:resendSent'));
            timeline.reload();
            delivery.reload();
          }}
        />
      ) : null}
    </Page>
  );
}
