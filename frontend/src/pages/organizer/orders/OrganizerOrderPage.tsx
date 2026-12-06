import { useTranslation } from 'react-i18next';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  getAdminOrderDetail,
  getOrderSupportSection,
  type OrderSupportDetails,
} from '../../../api/admin';
import { ApiClientError } from '../../../api/client';
import {
  Button,
  Callout,
  Card,
  CopyableId,
  DataTable,
  DescriptionList,
  KeyValueList,
  Page,
  PageHeader,
  type DataTableColumn,
} from '../../../components/ui';
import { formatMoney } from '../../../data/formatters';
import { formatAdminDateTime } from '../../../features/format/adminDateTime';
import { paymentProviderLabel } from '../../../features/format/adminLabels';
import {
  DeliveryBadge,
  OrderStatusBadge,
  PaymentStateBadge,
  TicketStatusBadge,
} from '../../../features/orders/orderLabels';
import { SectionState } from '../../../features/orders/SectionState';
import { shortId } from '../../../features/orders/shortId';
import { useAsync } from '../../../features/orders/useAsync';
import '../../../features/orders/adminOrdersLayout.css';

type Ticket = OrderSupportDetails['tickets'][number];
type RefundCase = OrderSupportDetails['payment']['cases'][number];
type Delivery = OrderSupportDetails['delivery'][number];

/** One order for an organizer: summary, items, tickets, payment and refunds, email delivery. Read only. */
export function OrganizerOrderPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const list = params.get('list');
  const back = {
    to: `/organizer/orders${list ? `?${list}` : ''}`,
    label: t('admin-orders:backToOrders'),
  };
  const order = useAsync((signal) => getAdminOrderDetail(id, 'organizer', signal), [id]);
  const payment = useAsync(
    (signal) => getOrderSupportSection(id, 'payment', 'organizer', signal),
    [id],
  );
  const tickets = useAsync(
    (signal) => getOrderSupportSection(id, 'tickets', 'organizer', signal),
    [id],
  );
  const delivery = useAsync(
    (signal) => getOrderSupportSection(id, 'delivery', 'organizer', signal),
    [id],
  );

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
    const status = order.state.error instanceof ApiClientError ? order.state.error.status : 0;
    const gone = status === 403 || status === 404 || status === 400;
    return (
      <Page>
        <PageHeader title={t('admin-orders:pageTitleLoading')} back={back} />
        <Callout
          tone="danger"
          role="alert"
          title={gone ? t('organizer:orderPage_noAccess') : t('admin-orders:orderFailed')}
          actions={
            gone ? undefined : (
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
  const attempt = payment.state.status === 'ready' ? payment.state.data.attempt : null;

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
  const ticketColumns: DataTableColumn<Ticket>[] = [
    {
      key: 'ticket',
      header: t('admin-orders:colTicket'),
      cell: (ticket) => {
        const value = ticket.referenceCode ?? ticket.id;
        return (
          <CopyableId value={value} display={shortId(value)} label={t('admin-orders:ticketId')} />
        );
      },
    },
    {
      key: 'status',
      header: t('admin-orders:colStatus'),
      cell: (ticket) => <TicketStatusBadge status={ticket.status} />,
    },
    {
      key: 'issued',
      header: t('admin-orders:colIssued'),
      mono: true,
      cell: (ticket) => formatAdminDateTime(ticket.issuedAt),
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
      key: 'origin',
      header: t('organizer:orderPage_colOrigin'),
      cell: (item) =>
        item.origin
          ? t(`organizer:orderPage_origin_${item.origin}`)
          : t('organizer:orderPage_origin_OPERATOR'),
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
  ];
  const venue = data.performanceVenueName ? ` · ${data.performanceVenueName}` : '';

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
            ? `${formatAdminDateTime(data.performanceStartsAt)}${venue}`
            : undefined
        }
        badges={
          <>
            <OrderStatusBadge status={data.status} />
            {attempt ? <PaymentStateBadge state={attempt.state} /> : null}
          </>
        }
      />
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
                        {venue}
                      </small>
                    ) : null}
                  </>
                ),
              },
              { label: t('admin-orders:fieldCreated'), value: formatAdminDateTime(data.createdAt) },
              {
                label: t('admin-orders:fieldPaid'),
                value: data.paidAt ? formatAdminDateTime(data.paidAt) : null,
                // The organizer order API does not return a paid time yet; the payment card carries it.
                hidden: !data.paidAt,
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
              <DataTable<Ticket>
                caption={t('admin-orders:sectionTickets')}
                columns={ticketColumns}
                rows={tickets.state.data}
                rowKey={(ticket) => ticket.id}
                empty={<p>{t('admin-orders:noTickets')}</p>}
              />
            ) : null}
          </SectionState>
        </Card>

        <Card title={t('admin-orders:sectionPayment')}>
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
      </div>
    </Page>
  );
}
