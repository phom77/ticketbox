import { translate, formatLanguage } from '../../../i18n';
import type { OrderStatus } from '../../../api/orders';

type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'muted';

export function orderStatusVariant(status: OrderStatus): BadgeVariant {
  switch (status) {
    case 'PAID':
      return 'success';
    case 'AWAITING_PAYMENT':
      return 'warning';
    case 'PAYMENT_FAILED':
      return 'error';
    case 'REFUNDED':
      return 'info';
    default:
      return 'muted';
  }
}

export function ticketStatusVariant(status: string): BadgeVariant {
  switch (status) {
    case 'VALID':
      return 'success';
    case 'USED':
      return 'info';
    case 'CANCELLED':
      return 'error';
    case 'TRANSFERRED':
      return 'warning';
    default:
      return 'muted';
  }
}

export function fmt(amount: number) {
  return amount.toLocaleString(formatLanguage(), { style: 'currency', currency: 'VND' });
}

export function fmtDate(iso: string) {
  return new Date(iso).toLocaleString(formatLanguage(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ticketStatusOptions() {
  return [
    { value: 'VALID', label: translate('status_VALID') },
    { value: 'USED', label: translate('status_USED') },
    { value: 'CANCELLED', label: translate('status_CANCELLED') },
    { value: 'TRANSFERRED', label: translate('status_TRANSFERRED') },
  ];
}
