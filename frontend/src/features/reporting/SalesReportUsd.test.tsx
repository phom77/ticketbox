import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SalesReport } from './SalesReport';

const api = vi.hoisted(() => ({
  getSalesSummary: vi.fn(),
  getSalesTrend: vi.fn(),
  getSalesBreakdown: vi.fn(),
  getSalesEvents: vi.fn(),
  getUsdRate: vi.fn(),
  exportSalesReport: vi.fn(),
}));
vi.mock('../../api/sales', () => api);
const profiles = vi.hoisted(() => ({ getOrganizationProfile: vi.fn() }));
vi.mock('../../api/organizationProfile', () => profiles);
vi.mock('../../components/feedback/toast-context', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}));
vi.mock('../organizations/OrganizationProvider', () => ({
  useOrganization: () => ({
    selected: { id: 'org-1', name: 'Dawn', grants: ['FINANCE', 'EVENTS'] },
  }),
}));

const figures = {
  ticketsSold: 12,
  ticketsRefunded: 2,
  netTickets: 10,
  orders: 6,
  grossSales: 1200000,
  refunds: 200000,
  netSales: 1000000,
};

describe('Sales report in USD', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getSalesEvents.mockResolvedValue({ content: [], page: 0, size: 20, hasMore: false });
    api.getSalesSummary.mockResolvedValue({
      scope: { type: 'ORGANIZATION' },
      from: '2026-12-01',
      to: '2026-12-07',
      timezone: 'Asia/Ho_Chi_Minh',
      provisional: false,
      ...figures,
    });
    api.getSalesTrend.mockResolvedValue({
      groupBy: 'day',
      timezone: 'Asia/Ho_Chi_Minh',
      from: '2026-12-01',
      to: '2026-12-07',
      provisional: false,
      buckets: [{ start: '2026-12-01T00:00:00', ...figures }],
    });
    api.getSalesBreakdown.mockResolvedValue({
      by: 'performance',
      timezone: 'Asia/Ho_Chi_Minh',
      from: '2026-12-01',
      to: '2026-12-07',
      provisional: false,
      rows: [],
    });
  });

  const open = () =>
    render(
      <MemoryRouter>
        <SalesReport finance />
      </MemoryRouter>,
    );

  it('converts stored VND at the platform rate, labels it and exports both currencies', async () => {
    profiles.getOrganizationProfile.mockResolvedValue({ reportingCurrency: 'USD' });
    api.getUsdRate.mockResolvedValue({ vndPerUsd: 25000, effectiveFrom: '2026-12-01' });
    api.exportSalesReport.mockResolvedValue({ blob: new Blob(['x']), filename: 'a.csv' });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    open();
    expect((await screen.findAllByText('$40.00')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('$48.00').length).toBeGreaterThan(0);
    expect(screen.queryByText(/≈/)).not.toBeInTheDocument();
    expect(screen.queryByText(/1 USD = /)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
    await waitFor(() =>
      expect(api.exportSalesReport).toHaveBeenCalledWith(
        expect.anything(),
        'csv',
        expect.anything(),
        'USD',
      ),
    );
  });

  it('falls back to VND with a clear message when no rate is set', async () => {
    profiles.getOrganizationProfile.mockResolvedValue({ reportingCurrency: 'USD' });
    api.getUsdRate.mockResolvedValue(undefined);
    open();
    expect(await screen.findByText(/no exchange rate is set yet/i)).toBeInTheDocument();
    expect(screen.getAllByText('₫1,000,000').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /export pdf/i }));
    await waitFor(() =>
      expect(api.exportSalesReport).toHaveBeenCalledWith(
        expect.anything(),
        'pdf',
        expect.anything(),
        undefined,
      ),
    );
  });

  it('says the rate could not be loaded, apart from a rate that is not set', async () => {
    profiles.getOrganizationProfile.mockResolvedValue({ reportingCurrency: 'USD' });
    api.getUsdRate.mockRejectedValue(new Error('offline'));
    open();
    expect(await screen.findByText(/could not load the usd exchange rate/i)).toBeInTheDocument();
    expect(screen.queryByText(/no exchange rate is set yet/i)).toBeNull();
    expect(screen.getAllByText('₫1,000,000').length).toBeGreaterThan(0);
  });

  it('stays in VND for an organization that kept the default', async () => {
    profiles.getOrganizationProfile.mockResolvedValue({ reportingCurrency: 'VND' });
    open();
    expect((await screen.findAllByText('₫1,000,000')).length).toBeGreaterThan(0);
    expect(api.getUsdRate).not.toHaveBeenCalled();
  });
});
