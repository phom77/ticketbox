import { useTranslation } from 'react-i18next';
import type { OrderStatus } from '../../api/orders';
import { Badge, type BadgeTone } from '../../components/ui/index';

const orderTones: Record<OrderStatus, BadgeTone> = {
  AWAITING_PAYMENT: 'warning',
  PAID: 'success',
  EXPIRED: 'neutral',
  CANCELLED: 'neutral',
  PAYMENT_FAILED: 'danger',
  REFUNDED: 'info',
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useTranslation();
  return (
    <Badge tone={orderTones[status] ?? 'neutral'}>
      {t(`admin-orders:status_${status}`, { defaultValue: status })}
    </Badge>
  );
}

const ticketTones: Record<string, BadgeTone> = {
  VALID: 'success',
  USED: 'info',
  CANCELLED: 'danger',
  TRANSFERRED: 'warning',
};

export function TicketStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return (
    <Badge tone={ticketTones[status] ?? 'neutral'}>
      {t(`admin-orders:ticket_${status}`, { defaultValue: status })}
    </Badge>
  );
}

const paymentTones: Record<string, BadgeTone> = {
  SUCCEEDED: 'success',
  RESOLVED_MANUALLY: 'success',
  APPROVED: 'info',
  FAILED: 'danger',
  REVIEW_REQUIRED: 'danger',
  RECONCILIATION_REQUIRED: 'danger',
  UNKNOWN: 'warning',
  REQUESTED: 'warning',
  HOLD_PENDING: 'warning',
  SETTLEMENT_PENDING: 'warning',
};

/** Payment attempt and refund case states in plain words. */
export function PaymentStateBadge({ state }: { state: string }) {
  const { t } = useTranslation();
  return (
    <Badge tone={paymentTones[state] ?? 'neutral'}>
      {t(`admin-orders:payState_${state}`, { defaultValue: state })}
    </Badge>
  );
}

export function DeliveryBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  const tone: BadgeTone =
    status === 'SENT'
      ? 'success'
      : status === 'FAILED'
        ? 'danger'
        : status === 'PENDING'
          ? 'warning'
          : 'neutral';
  return (
    <Badge tone={tone}>{t(`admin-orders:delivery_${status}`, { defaultValue: status })}</Badge>
  );
}
