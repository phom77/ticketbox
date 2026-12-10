import {
  getPaymentStatus,
  type Order,
  type PaymentInitiation,
  type PaymentProvider,
  type PaymentStatus,
} from '../../api/orders';
import type { EventView } from '../event/eventView';

/** The event context carried through checkout. */
export type CheckoutEvent = EventView;

const pendingPaymentKey = 'ticketbox.pending-payment';

type PendingPayment = {
  orderId: string;
  provider?: PaymentProvider;
};

export function readPendingPayment(): PendingPayment | null {
  try {
    const value = sessionStorage.getItem(pendingPaymentKey);
    return value ? (JSON.parse(value) as PendingPayment) : null;
  } catch {
    return null;
  }
}

export function rememberPendingPayment(orderId: string, provider: PaymentProvider) {
  sessionStorage.setItem(pendingPaymentKey, JSON.stringify({ orderId, provider }));
}

export function clearPendingPayment(orderId: string) {
  if (readPendingPayment()?.orderId === orderId) sessionStorage.removeItem(pendingPaymentKey);
}

export function orderWindowExpired(order: Order) {
  return (
    order.status === 'EXPIRED' ||
    (order.status === 'AWAITING_PAYMENT' && new Date(order.expiresAt).getTime() <= Date.now())
  );
}

export function paymentNeedsReview(state: PaymentStatus['attemptState']) {
  return state === 'RECONCILIATION_REQUIRED' || state === 'REVIEW_REQUIRED';
}

export function paymentStillVerifying(state: PaymentStatus['attemptState']) {
  return (
    state === 'UNKNOWN' ||
    state === 'PROCESSING' ||
    state === 'SUCCEEDED' ||
    paymentNeedsReview(state)
  );
}

/**
 * Payment dispatch is asynchronous: the first answer to "initiate" can be pending with no
 * payment URL yet. Wait a few seconds for the session to become ready before sending the buyer
 * to the verification page, so one click is enough in the usual case.
 */
export async function awaitPaymentSession(
  orderId: string,
  first: Pick<PaymentInitiation, 'attemptState' | 'paymentUrl'>,
  { attempts = 10, intervalMs = 1000 }: { attempts?: number; intervalMs?: number } = {},
): Promise<Pick<PaymentInitiation, 'attemptState' | 'paymentUrl'>> {
  const waiting = (state: PaymentInitiation['attemptState'] | null) =>
    state === 'CREATED' || state === 'PROCESSING' || state === 'UNKNOWN';
  let latest = first;
  for (
    let attempt = 0;
    attempt < attempts && !latest.paymentUrl && waiting(latest.attemptState);
    attempt += 1
  ) {
    await new Promise((resolve) => window.setTimeout(resolve, intervalMs));
    try {
      const status = await getPaymentStatus(orderId);
      latest = { attemptState: status.attemptState ?? 'UNKNOWN', paymentUrl: status.paymentUrl };
    } catch {
      return latest;
    }
  }
  return latest;
}
