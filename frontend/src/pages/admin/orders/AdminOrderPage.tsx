import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  getAdminOrderDetail,
  getAdminOrderTimeline,
  getAdminUser,
  getOrderSupportSection,
  retryAdminNotification,
  type OrderSupportDetails,
} from '../../../api/admin';
import { ApiClientError } from '../../../api/client';
import { AdminPageHeader } from '../../../components/admin/AdminPageHeader';
import { AdminSection } from '../../../components/admin/AdminSection';
import { DataTable, type DataTableColumn } from '../../../components/admin/DataTable';
import { DescriptionList } from '../../../components/admin/DescriptionList';
import { Timeline } from '../../../components/admin/Timeline';
import { useToast } from '../../../components/feedback/toast-context';
import { currency } from '../../../data/formatters';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { paymentProviderLabel } from '../../../features/format/adminLabels';
import { OrderRefundActions } from '../OrderRefundActions';
import { AdminTicketsTable } from './AdminTicketsTable';
import { CopyableId } from './CopyableId';
import { DeliveryBadge, OrderStatusBadge, PaymentStateBadge } from './orderLabels';
import { auditEntries, timelineItems } from './orderTimeline';
import { useAsync } from './useAsync';
import './AdminOrders.css';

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
  if (state.status === 'loading') return <p role="status">{t('admin-orders:sectionLoading')}</p>;
  if (state.status === 'error')
    return (
      <div className="admin-order-stack">
        <p role="alert">{t('admin-orders:sectionFailed')}</p>
        <div>
          <button type="button" className="admin-secondary-action" onClick={onRetry}>
            {t('admin-orders:retry')}
          </button>
        </div>
      </div>
    );
  return <>{children}</>;
}

/** One order: summary, timeline, items, tickets, payment, email delivery and the audit log. */
export function AdminOrderPage() {
  const { t } = useTranslation();
  const toast = useToast();
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const list = params.get('list');
  const backTo = `/admin/orders${list ? `?${list}` : ''}`;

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

  const back = (
    <Link className="admin-secondary-action admin-back-link" to={backTo}>
      <ArrowLeft size={16} aria-hidden="true" />
      {t('admin-orders:backToOrders')}
    </Link>
  );

  if (order.state.status === 'loading') {
    return (
      <>
        <AdminPageHeader title={t('admin-orders:pageTitleLoading')} actions={back} />
        <p role="status">{t('admin-orders:sectionLoading')}</p>
      </>
    );
  }
  if (order.state.status === 'error') {
    const missing =
      order.state.error instanceof ApiClientError &&
      (order.state.error.status === 404 || order.state.error.status === 400);
    return (
      <>
        <AdminPageHeader title={t('admin-orders:pageTitleLoading')} actions={back} />
        <div className="admin-notice error" role="alert">
          {missing ? t('admin-orders:notFound') : t('admin-orders:orderFailed')}{' '}
          {missing ? null : (
            <button
              type="button"
              className="admin-secondary-action ops-compact"
              onClick={order.reload}
            >
              {t('admin-orders:retry')}
            </button>
          )}
        </div>
      </>
    );
  }

  const data = order.state.data;
  const reference = data.referenceCode ?? id;
  const openRefund =
    payment.state.status === 'ready' &&
    payment.state.data.cases.some((item) =>
      ['REQUESTED', 'HOLD_PENDING', 'APPROVED'].includes(item.state),
    );
  const attempts =
    timeline.state.status === 'ready'
      ? timeline.state.data.filter((entry) => entry.kind === 'PAYMENT_INITIATED').length
      : null;
  const buyerData = buyer.state.status === 'ready' ? buyer.state.data : null;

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

  const itemColumns: DataTableColumn<(typeof data.items)[number]>[] = [
    { key: 'type', header: t('admin-orders:colTicketType'), cell: (item) => item.ticketTypeName },
    {
      key: 'qty',
      header: t('admin-orders:colQuantity'),
      align: 'end',
      cell: (item) => item.quantity,
    },
    {
      key: 'price',
      header: t('admin-orders:colUnitPrice'),
      align: 'end',
      cell: (item) => currency.format(item.unitPrice),
    },
    {
      key: 'subtotal',
      header: t('admin-orders:colSubtotal'),
      align: 'end',
      cell: (item) => currency.format(item.subtotal),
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
      align: 'end',
      cell: (item) => currency.format(item.amount),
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
          <button
            type="button"
            className="admin-secondary-action ops-compact"
            onClick={() => void retryEmail(item)}
          >
            {t('admin-orders:retryEmail')}
          </button>
        ) : null,
    },
  ];

  return (
    <>
      <AdminPageHeader
        title={reference}
        description={data.concertTitle}
        actions={
          <>
            {back}
            {openRefund ? (
              <a className="admin-primary-action" href="#order-payment">
                {t('admin-orders:reviewRefund')}
              </a>
            ) : null}
          </>
        }
      />
      <div className="admin-order-layout">
        <div className="admin-order-main">
          <AdminSection title={t('admin-orders:sectionSummary')}>
            <div className="admin-order-summary">
              <OrderStatusBadge status={data.status} />
              <span className="admin-order-total">{currency.format(data.totalAmount)}</span>
            </div>
            <DescriptionList
              items={[
                {
                  label: t('admin-orders:fieldEvent'),
                  value: (
                    <>
                      {data.concertTitle}
                      {data.performanceStartsAt ? (
                        <span className="admin-table-secondary">
                          {formatAdminDateTime(data.performanceStartsAt)}
                          {data.performanceVenueName ? ` · ${data.performanceVenueName}` : ''}
                        </span>
                      ) : null}
                    </>
                  ),
                },
                {
                  label: t('admin-orders:fieldBuyer'),
                  value: !buyerId ? null : buyerData ? (
                    <>
                      {buyerData.fullName}
                      <span className="admin-table-secondary">{buyerData.email}</span>
                      {buyerData.phone ? (
                        <span className="admin-table-secondary">{buyerData.phone}</span>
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
          </AdminSection>

          <AdminSection title={t('admin-orders:sectionItems')}>
            <DataTable
              caption={t('admin-orders:sectionItems')}
              columns={itemColumns}
              rows={data.items}
              rowKey={(item) => item.id}
            />
          </AdminSection>

          <AdminSection title={t('admin-orders:sectionTickets')}>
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
          </AdminSection>

          <div id="order-payment">
            <AdminSection title={t('admin-orders:sectionPayment')}>
              <SectionState state={payment.state} onRetry={payment.reload}>
                {payment.state.status === 'ready' ? (
                  <div className="admin-order-stack">
                    {payment.state.data.attempt ? (
                      <DescriptionList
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
                      <p>{t('admin-orders:noPayment')}</p>
                    )}
                    <h3 className="admin-order-subhead">{t('admin-orders:refundCases')}</h3>
                    <DataTable<RefundCase>
                      caption={t('admin-orders:refundCases')}
                      columns={caseColumns}
                      rows={payment.state.data.cases}
                      rowKey={(item) => item.id}
                      empty={<p>{t('admin-orders:noRefundCases')}</p>}
                    />
                    <OrderRefundActions
                      orderId={id}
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
            </AdminSection>
          </div>

          <AdminSection title={t('admin-orders:sectionEmail')}>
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
          </AdminSection>

          <AdminSection
            title={t('admin-orders:sectionAudit')}
            description={t('admin-orders:auditDescription')}
          >
            <SectionState state={timeline.state} onRetry={timeline.reload}>
              {timeline.state.status === 'ready' ? (
                auditEntries(timeline.state.data).length ? (
                  <Timeline
                    label={t('admin-orders:sectionAudit')}
                    items={timelineItems(auditEntries(timeline.state.data))}
                  />
                ) : (
                  <p>{t('admin-orders:noAudit')}</p>
                )
              ) : null}
            </SectionState>
          </AdminSection>
        </div>

        <aside className="admin-order-aside" aria-label={t('admin-orders:sectionTimeline')}>
          <AdminSection title={t('admin-orders:sectionTimeline')}>
            <SectionState state={timeline.state} onRetry={timeline.reload}>
              {timeline.state.status === 'ready' ? (
                timeline.state.data.length ? (
                  <Timeline
                    label={t('admin-orders:sectionTimeline')}
                    items={timelineItems(timeline.state.data)}
                  />
                ) : (
                  <p>{t('admin-orders:noTimeline')}</p>
                )
              ) : null}
            </SectionState>
          </AdminSection>
        </aside>
      </div>
    </>
  );
}
