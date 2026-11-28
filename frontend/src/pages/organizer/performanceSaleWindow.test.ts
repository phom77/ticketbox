import { describe, expect, it } from 'vitest';
import type { SaleDraft, SaleOffer } from '../../api/performanceManagement';
import { followSaleWindow, followsSaleWindow, saleWindowChanged } from './performanceSaleWindow';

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

  it('falls back to the whole window when an own window no longer fits', () => {
    const sale: SaleDraft = {
      version: 1,
      groups: [],
      offers: [offer('early', from.saleStartAt, '2026-12-03T00:00:00.000Z')],
    };
    expect(followSaleWindow(sale, from, to).offers[0]).toMatchObject(to);
  });

  it('returns the same draft when nothing moves', () => {
    const sale: SaleDraft = { version: 1, groups: [], offers: [] };
    expect(followSaleWindow(sale, from, to)).toBe(sale);
    expect(saleWindowChanged(from, { ...from })).toBe(false);
    expect(saleWindowChanged(from, to)).toBe(true);
  });
});
