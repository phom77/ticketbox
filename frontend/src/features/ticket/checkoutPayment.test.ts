import { beforeEach, describe, expect, it, vi } from 'vitest';

const getPaymentStatus = vi.hoisted(() => vi.fn());
vi.mock('../../api/orders', () => ({ getPaymentStatus }));

import { awaitPaymentSession } from './checkoutPayment';

describe('awaitPaymentSession', () => {
  beforeEach(() => {
    getPaymentStatus.mockReset();
  });

  it('returns at once when the payment URL is already there', async () => {
    const first = { attemptState: 'READY', paymentUrl: 'https://pay.example/1' } as const;
    expect(await awaitPaymentSession('o1', first, { intervalMs: 0 })).toEqual(first);
    expect(getPaymentStatus).not.toHaveBeenCalled();
  });

  it('waits for the session to become ready', async () => {
    getPaymentStatus
      .mockResolvedValueOnce({ attemptState: 'PROCESSING', paymentUrl: null })
      .mockResolvedValueOnce({ attemptState: 'READY', paymentUrl: 'https://pay.example/1' });
    const result = await awaitPaymentSession(
      'o1',
      { attemptState: 'UNKNOWN', paymentUrl: null },
      { intervalMs: 0 },
    );
    expect(result).toEqual({ attemptState: 'READY', paymentUrl: 'https://pay.example/1' });
    expect(getPaymentStatus).toHaveBeenCalledTimes(2);
  });

  it('stops on a terminal state and gives up after the attempts', async () => {
    getPaymentStatus.mockResolvedValue({ attemptState: 'FAILED', paymentUrl: null });
    expect(
      (
        await awaitPaymentSession(
          'o1',
          { attemptState: 'UNKNOWN', paymentUrl: null },
          { intervalMs: 0 },
        )
      ).attemptState,
    ).toBe('FAILED');
    getPaymentStatus.mockReset();
    getPaymentStatus.mockResolvedValue({ attemptState: 'UNKNOWN', paymentUrl: null });
    await awaitPaymentSession(
      'o1',
      { attemptState: 'UNKNOWN', paymentUrl: null },
      { attempts: 3, intervalMs: 0 },
    );
    expect(getPaymentStatus).toHaveBeenCalledTimes(3);
  });

  it('keeps the first answer when the status cannot be read', async () => {
    getPaymentStatus.mockImplementation(async () => {
      throw new Error('down');
    });
    const first = { attemptState: 'UNKNOWN', paymentUrl: null } as const;
    expect(await awaitPaymentSession('o1', first, { intervalMs: 0 })).toEqual(first);
  });
});
