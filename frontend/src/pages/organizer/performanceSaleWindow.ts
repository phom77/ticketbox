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

/** Web-only record of ticket types the organizer gave their own sale window (no backend field). */
const ownWindowIds = new Set<string>();

export function setOwnWindow(id: string, own: boolean) {
  if (own) ownWindowIds.add(id);
  else ownWindowIds.delete(id);
}

/** A ticket type has its own window when marked so, or when its dates differ from the performance. */
export function hasOwnWindow(offer: SaleOffer, window: SaleWindow) {
  return ownWindowIds.has(offer.id) || !followsSaleWindow(offer, window);
}

export type SaleWindowPlan = {
  sale: SaleDraft;
  /** Names of ticket types whose dates moved or that were switched off because they no longer fit. */
  changed: string[];
  /** Ids of ticket types that keep their own window. */
  own: string[];
};

/**
 * Moves ticket types that followed the previous performance sale window onto the new one. Types with
 * their own window (an early bird, say) are trimmed to fit the new window. A type that no longer fits
 * is switched off and keeps its dates so the review flags it; no window is ever replaced wholesale.
 */
export function planSaleWindow(
  sale: SaleDraft,
  from: SaleWindow,
  to: SaleWindow,
  isOwn: (offer: SaleOffer) => boolean = () => false,
): SaleWindowPlan {
  const starts = to.saleStartAt ? Date.parse(to.saleStartAt) : Number.NEGATIVE_INFINITY;
  const ends = Date.parse(to.saleEndAt);
  const endMoved = !sameInstant(from.saleEndAt, to.saleEndAt);
  const changed: string[] = [];
  const own: string[] = [];
  const offers = sale.offers.map((offer) => {
    const keepsOwn = isOwn(offer) || !followsSaleWindow(offer, from);
    let start = offer.saleStartAt;
    let end = offer.saleEndAt;
    if (keepsOwn) {
      own.push(offer.id);
      if (endMoved && sameInstant(end, from.saleEndAt) && ends > Date.parse(end))
        end = to.saleEndAt;
      if (Date.parse(start) < starts) start = to.saleStartAt as string;
      if (Date.parse(end) > ends) end = to.saleEndAt;
    } else {
      end = to.saleEndAt;
      start = to.saleStartAt ?? start;
    }
    if (Date.parse(start) >= Date.parse(end)) {
      if (!offer.active) return offer;
      changed.push(offer.name);
      return { ...offer, active: false };
    }
    if (start === offer.saleStartAt && end === offer.saleEndAt) return offer;
    if (keepsOwn) changed.push(offer.name);
    return { ...offer, saleStartAt: start, saleEndAt: end };
  });
  const moved = offers.some((offer, index) => offer !== sale.offers[index]);
  return { sale: moved ? { ...sale, offers } : sale, changed, own };
}

export function saleWindowChanged(from: SaleWindow, to: SaleWindow) {
  return (
    !sameInstant(from.saleEndAt, to.saleEndAt) ||
    (from.saleStartAt === null) !== (to.saleStartAt === null) ||
    (from.saleStartAt !== null && !sameInstant(from.saleStartAt, to.saleStartAt))
  );
}

/** Saves the ticket type windows after the schedule step changed the performance sale window. */
export async function syncSaleWindows(
  performanceId: string,
  from: SaleWindow,
  to: SaleWindow,
): Promise<string[]> {
  if (!saleWindowChanged(from, to)) return [];
  const draft = await getSaleDraft(performanceId);
  const plan = planSaleWindow(draft, from, to, (offer) => hasOwnWindow(offer, from));
  for (const id of plan.own) setOwnWindow(id, true);
  if (plan.sale !== draft) await saveSaleDraft(performanceId, plan.sale);
  return plan.changed;
}
