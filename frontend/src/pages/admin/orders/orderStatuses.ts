import type { OrderStatus } from '../../../api/orders';

export const orderStatuses: OrderStatus[] = [
  'AWAITING_PAYMENT',
  'PAID',
  'EXPIRED',
  'CANCELLED',
  'PAYMENT_FAILED',
  'REFUNDED',
];
