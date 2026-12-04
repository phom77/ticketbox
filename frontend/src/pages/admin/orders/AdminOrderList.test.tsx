import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminOrderList } from './AdminOrderList';
import { classifySearch } from './searchKind';

const api = vi.hoisted(() => ({
  getAdminOrderPage: vi.fn(),
  getAdminUsers: vi.fn(),
  exportAdminOrders: vi.fn(),
}));
vi.mock('../../../api/admin', () => api);
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../../components/feedback/toast-context', () => ({ useToast: () => toast }));
vi.mock('../../../components/admin/EventPerformancePicker', () => ({
  EventPerformancePicker: () => null,
}));

const order = {
  id: 'o1',
  referenceCode: 'DH-100',
  concertId: 'c1',
  concertTitle: 'Live show',
  status: 'PAID',
  totalAmount: 500000,
  paymentUrl: null,
  expiresAt: '2026-11-20T03:00:00Z',
  createdAt: '2026-11-20T02:00:00Z',
  provider: 'MOMO',
  currency: 'USD',
  items: [],
};

function renderList(url = '/admin/orders') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <AdminOrderList />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getAdminOrderPage.mockResolvedValue({
    content: [order],
    page: 0,
    size: 20,
    totalElements: 45,
    totalPages: 3,
  });
});

describe('classifySearch', () => {
  it('tells email, phone and reference apart', () => {
    expect(classifySearch('ann@example.com')).toBe('email');
    expect(classifySearch('+84 912 345 678')).toBe('phone');
    expect(classifySearch('DH-100')).toBe('reference');
  });
});

describe('AdminOrderList', () => {
  it('lists orders as rows that open the order page, with real pagination', async () => {
    renderList();
    const link = await screen.findByRole('link', { name: /DH-100/ });
    expect(link).toHaveAttribute('href', '/admin/orders/o1');
    expect(screen.getByText('Showing 1–1 of 45')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() =>
      expect(api.getAdminOrderPage).toHaveBeenLastCalledWith(
        expect.anything(),
        1,
        20,
        expect.anything(),
      ),
    );
  });

  it('formats each total in the order currency', async () => {
    renderList();
    expect(await screen.findByText('$500,000.00')).toBeInTheDocument();
  });

  it('exports the filtered list as CSV and says when it was capped', async () => {
    const createUrl = vi.fn(() => 'blob:orders');
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    api.exportAdminOrders.mockResolvedValue({
      blob: new Blob(['a']),
      filename: 'orders-20261204.csv',
      truncated: true,
    });
    renderList('/admin/orders?status=PAID&q=DH-1');
    await screen.findByText('Live show');
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() =>
      expect(api.exportAdminOrders).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'PAID', q: 'DH-1' }),
      ),
    );
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('first 10000'));
    click.mockRestore();
  });

  it('tells the user when the export fails', async () => {
    api.exportAdminOrders.mockRejectedValue(new Error('down'));
    renderList();
    await screen.findByText('Live show');
    await userEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it('searches an order reference as a prefix', async () => {
    renderList('/admin/orders?q=DH-1');
    await screen.findByText('Live show');
    expect(api.getAdminOrderPage).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'DH-1' }),
      0,
      20,
      expect.anything(),
    );
    expect(api.getAdminUsers).not.toHaveBeenCalled();
  });

  it('resolves an email to the buyer before filtering orders', async () => {
    api.getAdminUsers.mockResolvedValue({
      content: [{ id: 'b1', email: 'ann@example.com', phone: null }],
    });
    renderList('/admin/orders?q=ann@example.com');
    await screen.findByText('Live show');
    expect(api.getAdminOrderPage).toHaveBeenCalledWith(
      expect.objectContaining({ buyerId: 'b1' }),
      0,
      20,
      expect.anything(),
    );
  });

  it('says when no account matches the email', async () => {
    api.getAdminUsers.mockResolvedValue({ content: [] });
    renderList('/admin/orders?q=nobody@example.com');
    expect(await screen.findByText(/No account matches/)).toBeInTheDocument();
    expect(api.getAdminOrderPage).not.toHaveBeenCalled();
  });

  it('shows a distinct filtered-empty state and a retryable error', async () => {
    api.getAdminOrderPage.mockResolvedValueOnce({
      content: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
    renderList('/admin/orders?status=PAID');
    expect(await screen.findByText(/No orders match/)).toBeInTheDocument();
  });

  it('offers a retry when loading fails', async () => {
    api.getAdminOrderPage.mockRejectedValueOnce(new Error('down'));
    renderList();
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Live show')).toBeInTheDocument();
  });
});
