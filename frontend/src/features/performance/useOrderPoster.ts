import { useEffect, useState } from 'react';
import type { Order } from '../../api/orders';
import { loadOrderEventInfo, type OrderEventInfo } from './checkoutPresentation';

/**
 * The poster and the refund policy of an order's event; both are `null` while unknown or when the
 * event has none. `known` is a poster the caller already holds.
 */
export function useOrderEventInfo(
  order: Order | null | undefined,
  known?: string | null,
): OrderEventInfo {
  const [loaded, setLoaded] = useState<(OrderEventInfo & { orderId: string }) | null>(null);
  const orderId = order?.id;

  useEffect(() => {
    if (!order) return;
    const controller = new AbortController();
    void loadOrderEventInfo(order, controller.signal).then((info) => {
      if (!controller.signal.aborted) setLoaded({ orderId: order.id, ...info });
    });
    return () => controller.abort();
    // The info depends on the order identity, not on each refreshed snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const current = loaded && loaded.orderId === orderId ? loaded : null;
  return { poster: known ?? current?.poster ?? null, refundPolicy: current?.refundPolicy ?? null };
}

/** The poster image of an order's event, or `null` while unknown or when there is none. */
export function useOrderPoster(order: Order | null | undefined, known?: string | null) {
  return useOrderEventInfo(order, known).poster;
}
