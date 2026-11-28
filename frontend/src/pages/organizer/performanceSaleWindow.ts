import {
  getSaleDraft,
  saveSaleDraft,
  type ManagedPerformance,
  type SaleDraft,
  type SaleOffer,
} from '../../api/performanceManagement';

export type SaleWindow = Pick<ManagedPerformance, 'saleStartAt' | 'saleEndAt'>;

const sameInstant = (left: string | null, right: string | null) =>
  left !== null && right !== null && Date.parse(left) === Date.parse(right);

/** A ticket type follows the performance when it sells for the whole performance sale window. */
export function followsSaleWindow(offer: SaleOffer, window: SaleWindow) {
  return (
    sameInstant(offer.saleEndAt, window.saleEndAt) &&
    (window.saleStartAt === null || sameInstant(offer.saleStartAt, window.saleStartAt))
  );
}

/**
 * Moves ticket types that followed the previous performance sale window onto the new one. Types with
 * their own window (an early bird, say) keep it, trimmed so that it still fits inside the new window.
 */
export function followSaleWindow(sale: SaleDraft, from: SaleWindow, to: SaleWindow): SaleDraft {
  const starts = to.saleStartAt ? Date.parse(to.saleStartAt) : Number.NEGATIVE_INFINITY;
  const ends = Date.parse(to.saleEndAt);
  let changed = false;
  const offers = sale.offers.map((offer) => {
    let next = offer;
    if (followsSaleWindow(offer, from)) {
      next = {
        ...offer,
        saleEndAt: to.saleEndAt,
        saleStartAt: to.saleStartAt ?? offer.saleStartAt,
      };
    } else {
      let start = offer.saleStartAt;
      let end = offer.saleEndAt;
      if (Date.parse(start) < starts) start = to.saleStartAt as string;
      if (Date.parse(end) > ends) end = to.saleEndAt;
      if (Date.parse(start) >= Date.parse(end))
        ({ saleStartAt: start, saleEndAt: end } = {
          saleStartAt: to.saleStartAt ?? offer.saleStartAt,
          saleEndAt: to.saleEndAt,
        });
      if (start !== offer.saleStartAt || end !== offer.saleEndAt)
        next = { ...offer, saleStartAt: start, saleEndAt: end };
    }
    if (next !== offer) changed = true;
    return next;
  });
  return changed ? { ...sale, offers } : sale;
}

export function saleWindowChanged(from: SaleWindow, to: SaleWindow) {
  return (
    !sameInstant(from.saleEndAt, to.saleEndAt) ||
    (from.saleStartAt === null) !== (to.saleStartAt === null) ||
    (from.saleStartAt !== null && !sameInstant(from.saleStartAt, to.saleStartAt))
  );
}

/** Saves the ticket type windows after the schedule step changed the performance sale window. */
export async function syncSaleWindows(performanceId: string, from: SaleWindow, to: SaleWindow) {
  if (!saleWindowChanged(from, to)) return;
  const sale = await getSaleDraft(performanceId);
  const next = followSaleWindow(sale, from, to);
  if (next !== sale) await saveSaleDraft(performanceId, next);
}
