import type { Order } from '../../api/orders';
import { getEvent } from '../../api/performances';
import { hasPerformanceDetails, loadConcertView, orderView } from '../event/eventView';
import { translate } from '../../i18n';
import type { OrderSummaryLine } from '../../components/audience';
import { formatPrice } from '../price/price';
import type { CheckoutEvent } from '../ticket/checkoutPayment';
import type { CheckoutSelection } from '../ticketSelection/selection';

export function seatDescription(item: {
  sectionLabel?: string | null;
  rowLabel?: string | null;
  seatLabel?: string | null;
  /** When the section carries the ticket type's own name, it is not repeated. */
  ticketTypeName?: string | null;
}) {
  const seat =
    item.rowLabel && item.seatLabel
      ? translate('performances:seat', { row: item.rowLabel, seat: item.seatLabel })
      : null;
  const section =
    item.sectionLabel?.trim().toLocaleLowerCase() ===
    item.ticketTypeName?.trim().toLocaleLowerCase()
      ? null
      : item.sectionLabel;
  return [section, seat].filter(Boolean).join(' · ');
}

export async function checkoutPresentation(
  order: Order,
  signal: AbortSignal,
): Promise<{
  event: CheckoutEvent;
  selection: CheckoutSelection[];
}> {
  const concert = hasPerformanceDetails(order)
    ? null
    : await loadConcertView(order.concertId, signal);
  const event: CheckoutEvent = orderView(order, concert);
  return {
    event,
    selection: order.items.map((item) => ({
      id: order.performanceId ? item.id : item.ticketTypeId,
      name: item.ticketTypeName,
      price: item.unitPrice,
      quantity: item.quantity,
      sectionLabel: item.sectionLabel,
      rowLabel: item.rowLabel,
      seatLabel: item.seatLabel,
    })),
  };
}

export type OrderEventInfo = { poster: string | null; refundPolicy: string | null };

/**
 * Best-effort poster and refund policy for an order: the event's own, else the poster of the
 * legacy concert the performance links. Legacy concerts have no refund policy text.
 */
export async function loadOrderEventInfo(
  order: Order,
  signal: AbortSignal,
): Promise<OrderEventInfo> {
  try {
    if (!hasPerformanceDetails(order)) {
      return {
        poster: (await loadConcertView(order.concertId, signal))?.image ?? null,
        refundPolicy: null,
      };
    }
    if (!order.eventId) return { poster: null, refundPolicy: null };
    const event = await getEvent(order.eventId, signal);
    const refundPolicy = event.refundPolicy?.trim() || null;
    if (event.posterUrl) return { poster: event.posterUrl, refundPolicy };
    const legacyId = event.performances.find(
      (performance) => performance.id === order.performanceId,
    )?.legacyConcertId;
    return {
      poster: legacyId ? ((await loadConcertView(legacyId, signal))?.image ?? null) : null,
      refundPolicy,
    };
  } catch {
    return { poster: null, refundPolicy: null };
  }
}

export async function loadOrderPoster(order: Order, signal: AbortSignal): Promise<string | null> {
  return (await loadOrderEventInfo(order, signal)).poster;
}

type OrderLinesProps = {
  order?: Order | null;
  selection?: CheckoutSelection[];
};

/** The lines of an order, or of the selection before the order exists, for the order summary. */
export function checkoutSummaryLines({
  order,
  selection = [],
}: OrderLinesProps): OrderSummaryLine[] {
  const lines = order
    ? order.items
    : selection.map((item) => ({
        id: item.id,
        ticketTypeName: item.name,
        quantity: item.quantity,
        unitPrice: item.price,
        subtotal: item.quantity * item.price,
        sectionLabel: item.sectionLabel,
        rowLabel: item.rowLabel,
        seatLabel: item.seatLabel,
      }));
  const currency = order ? order.currency : selection[0]?.currency;
  return lines.map((item) => {
    const location = seatDescription(item);
    const each =
      item.quantity > 1
        ? translate('purchase:checkoutEach', { price: formatPrice(item.unitPrice, currency) })
        : '';
    return {
      id: item.id,
      label: item.ticketTypeName,
      quantity: item.quantity,
      detail: [location, each].filter(Boolean).join(' · ') || undefined,
      amount: item.subtotal,
    };
  });
}
