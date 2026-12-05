import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SalesBreakdown, SalesSummary, SalesTrend } from '../../../api/sales';
import { AdminSalesReport } from './AdminSalesReport';
import { AdminReportFilters } from './adminReportFilters';
import { AdminReportActions } from './reportActions';
import { useAdminReportFilters } from './useAdminReportFilters';

const api = vi.hoisted(() => ({
  getAdminSalesSummary: vi.fn(),
  getAdminSalesTrend: vi.fn(),
  getAdminSalesBreakdown: vi.fn(),
  exportAdminSalesReport: vi.fn(),
}));
vi.mock('../../../api/sales', () => api);
const organizations = vi.hoisted(() => ({ getApprovedOrganizations: vi.fn() }));
vi.mock('../../../api/organizations', () => organizations);
vi.mock('../../../api/operations', () => ({
  getOperationsEvents: vi
    .fn()
    .mockResolvedValue({ content: [{ id: 'e1', title: 'Opening night' }] }),
}));
vi.mock('../../../components/feedback/toast-context', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}));

const summary: SalesSummary = {
  scope: { type: 'PLATFORM' },
  from: '2026-12-01',
  to: '2026-12-30',
  timezone: 'Asia/Ho_Chi_Minh',
  provisional: false,
  ticketsSold: 12,
  ticketsRefunded: 2,
  netTickets: 10,
  orders: 6,
  grossSales: 1200000,
  refunds: 200000,
  netSales: 1000000,
};
const trend: SalesTrend = {
  groupBy: 'day',
  timezone: 'Asia/Ho_Chi_Minh',
  from: '2026-12-01',
  to: '2026-12-30',
  provisional: false,
  buckets: [
    {
      start: '2026-12-01T00:00:00',
      ticketsSold: 12,
      ticketsRefunded: 2,
      netTickets: 10,
      orders: 6,
      grossSales: 1200000,
      refunds: 200000,
      netSales: 1000000,
    },
  ],
};
const figures = {
  ticketsSold: 12,
  ticketsRefunded: 2,
  netTickets: 10,
  orders: 6,
  grossSales: 1200000,
  refunds: 200000,
  netSales: 1000000,
  provisional: false,
};
const breakdown = (by: SalesBreakdown['by']): SalesBreakdown => ({
  by,
  timezone: 'Asia/Ho_Chi_Minh',
  from: '2026-12-01',
  to: '2026-12-30',
  provisional: false,
  rows:
    by === 'organization'
      ? [{ key: 'org-1', ...figures }]
      : by === 'event'
        ? [{ key: 'e1', eventId: 'e1', label: 'Opening night', ...figures }]
        : [{ label: 'MOMO', ...figures }],
});

beforeEach(() => {
  vi.clearAllMocks();
  api.getAdminSalesSummary.mockResolvedValue(summary);
  api.getAdminSalesTrend.mockResolvedValue(trend);
  api.getAdminSalesBreakdown.mockImplementation((_query: unknown, by: SalesBreakdown['by']) =>
    Promise.resolve(breakdown(by)),
  );
  organizations.getApprovedOrganizations.mockResolvedValue([
    { id: 'org-1', name: 'Acme Live', initialManagerId: 'm1' },
    { id: 'org-2', name: 'Other Org', initialManagerId: 'm2' },
  ]);
});

function Harness() {
  const filters = useAdminReportFilters();
  return (
    <>
      <AdminReportActions />
      <AdminReportFilters {...filters} values={filters.values} />
      <AdminSalesReport filters={filters.values} />
    </>
  );
}

function renderReport() {
  return render(
    <MemoryRouter initialEntries={['/admin/reports?view=sales']}>
      <Harness />
    </MemoryRouter>,
  );
}

describe('AdminSalesReport', () => {
  it('groups the breakdowns into one tabbed card', async () => {
    renderReport();
    expect(await screen.findByRole('tablist', { name: 'Sales breakdown' })).toBeInTheDocument();
    expect(await screen.findByText('Acme Live')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Event/ }));
    const table = screen.getByRole('table', { name: 'Event' });
    expect(within(table).getByText('Opening night')).toBeInTheDocument();
    expect(screen.queryByText('Acme Live')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Payment provider/ }));
    expect(
      within(screen.getByRole('table', { name: 'Payment provider' })).getByText('MoMo'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/commission|fee/i)).not.toBeInTheDocument();
    expect(api.getAdminSalesSummary.mock.calls[0][0].organizationId).toBeUndefined();
  });

  it('gives rows without an organization no special label', async () => {
    api.getAdminSalesBreakdown.mockImplementation((_query: unknown, by: SalesBreakdown['by']) =>
      Promise.resolve(
        by === 'organization'
          ? { ...breakdown(by), rows: [{ key: 'gone', label: 'Old partner', ...figures }] }
          : breakdown(by),
      ),
    );
    renderReport();
    expect(await screen.findByText('Old partner')).toBeInTheDocument();
    expect(screen.queryByText(/legacy/i)).not.toBeInTheDocument();
  });

  it('applies a period preset at once, with no apply button', async () => {
    renderReport();
    await screen.findByText('Acme Live');
    expect(screen.queryByRole('button', { name: /apply/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Today' }));
    await waitFor(() => {
      const last =
        api.getAdminSalesSummary.mock.calls[api.getAdminSalesSummary.mock.calls.length - 1][0];
      expect(last.from).toBe(last.to);
    });
  });

  it('replaces the notices with trend charts, top events and a ticket split', async () => {
    renderReport();
    await screen.findByText('Acme Live');
    expect(screen.queryByText(/Asia\/Ho_Chi_Minh/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Provisional/)).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Revenue' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Ticket volume' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Top events by tickets' })).toBeInTheDocument();
    const share = screen.getByRole('list', { name: 'Ticket share' });
    expect(within(share).getByText('MoMo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Organization' }));
    expect(
      within(screen.getByRole('list', { name: 'Ticket share' })).getByText('Acme Live'),
    ).toBeInTheDocument();
  });

  it('picks a custom range in a popover and shows it on the pill', async () => {
    renderReport();
    await screen.findByText('Acme Live');
    expect(screen.queryByRole('textbox', { name: /From/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose a date range' });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Apply$/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('radio', { name: /\d{4}/ })).toBeChecked();
  });

  it('closes the range popover on Escape without changing the period', async () => {
    renderReport();
    await screen.findByText('Acme Live');
    const before = api.getAdminSalesSummary.mock.calls.length;
    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.getAdminSalesSummary.mock.calls.length).toBe(before);
  });

  it('paginates long breakdowns instead of listing every row', async () => {
    api.getAdminSalesBreakdown.mockImplementation((_query: unknown, by: SalesBreakdown['by']) =>
      Promise.resolve(
        by === 'event'
          ? {
              ...breakdown(by),
              rows: Array.from({ length: 25 }, (_, index) => ({
                key: `e${index}`,
                eventId: `e${index}`,
                label: `Event ${index + 1}`,
                ...figures,
              })),
            }
          : breakdown(by),
      ),
    );
    renderReport();
    await screen.findByText('Acme Live');
    fireEvent.click(screen.getByRole('tab', { name: /Event/ }));
    expect(screen.getByText('Event 10')).toBeInTheDocument();
    expect(screen.queryByText('Event 11')).not.toBeInTheDocument();
    expect(screen.getByText('Showing 1–10 of 25')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Event 11')).toBeInTheDocument();
    expect(screen.getByText('Showing 11–20 of 25')).toBeInTheDocument();
  });

  it('filters by organization and drops the organization tab', async () => {
    renderReport();
    await screen.findByText('Acme Live');
    fireEvent.focus(screen.getByRole('combobox', { name: 'Organization' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Other Org' }));
    await waitFor(() =>
      expect(api.getAdminSalesSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({ organizationId: 'org-2' }),
        expect.anything(),
        { compare: 'previous' },
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole('tab', { name: /Organization/ })).not.toBeInTheDocument(),
    );
  });

  it('exports the filtered report as CSV', async () => {
    api.exportAdminSalesReport.mockResolvedValue({ blob: new Blob(['x']), filename: 'sales.csv' });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    renderReport();
    await screen.findByText('Acme Live');
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(api.exportAdminSalesReport).toHaveBeenCalledTimes(1));
  });

  it('shows an error with retry when figures fail to load', async () => {
    api.getAdminSalesSummary.mockRejectedValueOnce(new Error('boom'));
    renderReport();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load sales figures.');
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByText('Acme Live')).toBeInTheDocument();
  });
});
