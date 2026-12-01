import { useTranslation } from 'react-i18next';
import { StatusBadge } from '../../../components/admin/StatusBadge';
import type { BadgeTone } from '../../../components/admin/statusTones';
import type { OrderStatus } from '../../../api/orders';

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
    <StatusBadge tone={orderTones[status] ?? 'neutral'}>
      {t(`admin-orders:status_${status}`, { defaultValue: status })}
    </StatusBadge>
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
    <StatusBadge tone={ticketTones[status] ?? 'neutral'}>
      {t(`admin-orders:ticket_${status}`, { defaultValue: status })}
    </StatusBadge>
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
    <StatusBadge tone={paymentTones[state] ?? 'neutral'}>
      {t(`admin-orders:payState_${state}`, { defaultValue: state })}
    </StatusBadge>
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
    <StatusBadge tone={tone}>
      {t(`admin-orders:delivery_${status}`, { defaultValue: status })}
    </StatusBadge>
  );
}
