import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as admin from '../../../api/admin';
import * as sales from '../../../api/sales';
import { ToastProvider } from '../../../components/feedback/ToastProvider';
import { OrganizerOrderList } from './OrganizerOrderList';

vi.mock('../../../api/admin');
vi.mock('../../../api/sales');
vi.mock('../../../components/admin/EventPerformancePicker', () => ({
  EventPerformancePicker: () => null,
}));

const order = {
  id: 'o1',
  referenceCode: 'TB-1',
  concertId: 'c1',
  concertTitle: 'Live show',
  status: 'PAID' as const,
  totalAmount: 500000,
  currency: 'VND',
  paymentUrl: null,
  expiresAt: '2026-12-01T00:00:00Z',
  createdAt: '2026-12-01T00:00:00Z',
  items: [],
};
const pageOf = { content: [order], page: 0, size: 20, totalElements: 1, totalPages: 1 };

function renderPage(url = '/organizer/orders') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <OrganizerOrderList />
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('OrganizerOrderList', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(admin.getOrganizerOrderPage).mockResolvedValue(pageOf);
    vi.mocked(admin.searchAdminOrders).mockResolvedValue(pageOf);
    vi.mocked(sales.getSalesSummary).mockResolvedValue({ orders: 0, netTickets: 0 } as never);
  });

  it('lists orders with links to the order page and passes the filters', async () => {
    renderPage('/organizer/orders?status=PAID&from=2026-11-01&to=2026-11-30&q=TB');
    const link = await screen.findByRole('link', { name: /TB-1/ });
    expect(link.getAttribute('href')).toMatch(/^\/organizer\/orders\/o1\?list=/);
    expect(admin.getOrganizerOrderPage).toHaveBeenCalledWith(
      { concertId: undefined, status: 'PAID', from: '2026-11-01', to: '2026-11-30', q: 'TB' },
      0,
      20,
      expect.anything(),
    );
  });

  it('shows period figures for the chosen dates only', async () => {
    vi.mocked(sales.getSalesSummary).mockResolvedValue({
      orders: 3,
      netTickets: 7,
      ticketsSold: 8,
      ticketsRefunded: 1,
      grossSales: 4000000,
      refunds: 500000,
      netSales: 3500000,
    } as never);
    renderPage('/organizer/orders?from=2026-11-01&to=2026-11-30');
    expect(await screen.findByText('Net sales')).toBeInTheDocument();
    expect(screen.getByText(/3,500,000/)).toBeInTheDocument();
  });

  it('exports with the current filters', async () => {
    vi.mocked(admin.exportOrganizerOrders).mockResolvedValue({
      blob: new Blob(['x']),
      filename: 'orders.csv',
      truncated: true,
    });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    renderPage('/organizer/orders?status=PAID');
    await userEvent.click(await screen.findByRole('button', { name: 'Export CSV' }));
    expect(admin.exportOrganizerOrders).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PAID' }),
    );
    expect(await screen.findByText(/first 10000 orders|first 10,000 orders/)).toBeInTheDocument();
  });

  it('looks up by buyer email through the support lookup', async () => {
    renderPage('/organizer/orders?by=buyerEmail&q=ha%40example.com');
    await screen.findByRole('link', { name: /TB-1/ });
    expect(admin.searchAdminOrders).toHaveBeenCalledWith(
      { field: 'buyerEmail', value: 'ha@example.com' },
      { page: 0, size: 20, concertId: undefined },
      'organizer',
      expect.anything(),
    );
  });
});
