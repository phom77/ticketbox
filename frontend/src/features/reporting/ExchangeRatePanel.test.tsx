import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ExchangeRatePanel } from './ExchangeRatePanel';

const api = vi.hoisted(() => ({ getUsdRateHistory: vi.fn(), setUsdRate: vi.fn() }));
vi.mock('../../api/exchangeRate', () => api);
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../components/feedback/toast-context', () => ({ useToast: () => toast }));

const history = {
  current: { vndPerUsd: 25000, effectiveFrom: '2026-12-01' },
  history: [
    { id: 'r1', vndPerUsd: 25000, effectiveFrom: '2026-12-01', createdAt: '2026-11-30T00:00:00Z' },
  ],
};

describe('ExchangeRatePanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getUsdRateHistory.mockResolvedValue(history);
  });

  it('shows the current rate and saves a new one with its effective date', async () => {
    api.setUsdRate.mockResolvedValue({
      data: { ...history, current: { vndPerUsd: 25400.5, effectiveFrom: '2026-12-05' } },
    });
    render(<ExchangeRatePanel />);
    expect(await screen.findByText(/1 USD = 25,000 VND/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('VND per 1 USD'), { target: { value: '25400.5' } });
    const date = screen.getByLabelText('Effective from, date');
    fireEvent.change(date, { target: { value: '12/05/2026' } });
    fireEvent.blur(date);
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }));
    await waitFor(() => expect(api.setUsdRate).toHaveBeenCalledWith(25400.5, '2026-12-05'));
    expect(toast.success).toHaveBeenCalledWith('Exchange rate saved.');
    expect(await screen.findByText(/1 USD = 25,400.5 VND/)).toBeInTheDocument();
  });

  it('rejects an out-of-range rate without calling the server', async () => {
    render(<ExchangeRatePanel />);
    fireEvent.change(await screen.findByLabelText('VND per 1 USD'), { target: { value: '0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save rate' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/between 1 and 1,000,000/);
    expect(api.setUsdRate).not.toHaveBeenCalled();
  });
});
