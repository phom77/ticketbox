import { describe, expect, it } from 'vitest';
import type { SaleDraft, SaleOffer } from '../../api/performanceManagement';
import {
  hasOwnWindow,
  planSaleWindow,
  saleWindowChanged,
  followsSaleWindow,
  setOwnWindow,
} from './performanceSaleWindow';

const followSaleWindow = (sale: SaleDraft, a: typeof from, b: typeof to, isOwn?: () => boolean) =>
  planSaleWindow(sale, a, b, isOwn).sale;

const from = { saleStartAt: '2026-12-01T03:00:00.000Z', saleEndAt: '2026-12-31T13:00:00.000Z' };
const to = { saleStartAt: '2026-12-05T03:00:00.000Z', saleEndAt: '2027-01-15T13:00:00.000Z' };

const offer = (id: string, saleStartAt: string, saleEndAt: string): SaleOffer => ({
  id,
  groupId: 'g1',
  name: id,
  price: 1000,
  currency: 'VND',
  active: true,
  saleStartAt,
  saleEndAt,
});

describe('sale window following', () => {
  it('recognises a ticket type that sells for the whole window', () => {
    expect(followsSaleWindow(offer('a', from.saleStartAt, from.saleEndAt), from)).toBe(true);
    expect(followsSaleWindow(offer('a', from.saleStartAt, '2026-12-10T00:00:00.000Z'), from)).toBe(
      false,
    );
  });

  it('moves following types to the new window and keeps early birds inside it', () => {
    const sale: SaleDraft = {
      version: 3,
      groups: [],
      offers: [
        offer('main', from.saleStartAt, from.saleEndAt),
        offer('early', from.saleStartAt, '2026-12-20T00:00:00.000Z'),
        offer('late', '2026-12-25T00:00:00.000Z', from.saleEndAt),
      ],
    };
    const next = followSaleWindow(sale, from, to);
    expect(next.offers[0]).toMatchObject(to);
    expect(next.offers[1]).toMatchObject({
      saleStartAt: to.saleStartAt,
      saleEndAt: '2026-12-20T00:00:00.000Z',
    });
    expect(next.offers[2]).toMatchObject({ saleStartAt: '2026-12-25T00:00:00.000Z' });
  });

  it('switches off an own window that no longer fits instead of resetting it', () => {
    const early = offer('early', from.saleStartAt, '2026-12-03T00:00:00.000Z');
    const sale: SaleDraft = { version: 1, groups: [], offers: [early] };
    const plan = planSaleWindow(sale, from, to);
    expect(plan.sale.offers[0]).toEqual({ ...early, active: false });
    expect(plan.changed).toEqual(['early']);
  });

  it('keeps a trimmed window marked as own even when it equals the performance window', () => {
    const sale: SaleDraft = {
      version: 1,
      groups: [],
      offers: [offer('long', from.saleStartAt, '2027-02-01T00:00:00.000Z')],
    };
    const plan = planSaleWindow(sale, from, to);
    expect(plan.sale.offers[0]).toMatchObject(to);
    expect(plan.own).toEqual(['long']);
    setOwnWindow('long', true);
    expect(hasOwnWindow(plan.sale.offers[0], to)).toBe(true);
    setOwnWindow('long', false);
    expect(hasOwnWindow(plan.sale.offers[0], to)).toBe(false);
  });

  it('extends tiers that ended at the old performance end when the end moves later', () => {
    const sale: SaleDraft = {
      version: 1,
      groups: [],
      offers: [offer('late', '2026-12-25T00:00:00.000Z', from.saleEndAt)],
    };
    expect(followSaleWindow(sale, from, to).offers[0]).toMatchObject({
      saleStartAt: '2026-12-25T00:00:00.000Z',
      saleEndAt: to.saleEndAt,
    });
  });

  it('never produces a start at or after the end when the new start is open', () => {
    const open = { saleStartAt: null, saleEndAt: '2026-12-02T00:00:00.000Z' };
    const sale: SaleDraft = {
      version: 1,
      groups: [],
      offers: [offer('main', from.saleStartAt, from.saleEndAt)],
    };
    const [next] = planSaleWindow(sale, from, open).sale.offers;
    expect(Date.parse(next.saleStartAt) < Date.parse(next.saleEndAt) || !next.active).toBe(true);
  });

  it('returns the same draft when nothing moves', () => {
    const sale: SaleDraft = { version: 1, groups: [], offers: [] };
    expect(followSaleWindow(sale, from, to)).toBe(sale);
    expect(saleWindowChanged(from, { ...from })).toBe(false);
    expect(saleWindowChanged(from, to)).toBe(true);
  });
});
