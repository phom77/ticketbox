import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminOrderPage } from './AdminOrderPage';

const api = vi.hoisted(() => ({
  getAdminOrderDetail: vi.fn(),
  getAdminOrderTimeline: vi.fn(),
  getAdminUser: vi.fn(),
  getOrderSupportSection: vi.fn(),
  retryAdminNotification: vi.fn(),
  updateAdminTicketStatus: vi.fn(),
  resendOrderTickets: vi.fn(),
  decideOrderRefund: vi.fn(),
}));
vi.mock('../../../api/admin', () => api);
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('../../../components/feedback/toast-context', () => ({ useToast: () => toast }));
vi.mock('../../../features/auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'admin-1', role: 'ADMIN' } }),
}));

const order = {
  id: '11111111-2222-3333-4444-555555555555',
  referenceCode: 'DH-100',
  concertId: 'c1',
  concertTitle: 'Live show',
  status: 'PAID',
  currency: 'USD',
  totalAmount: 500000,
  paymentUrl: null,
  expiresAt: '2026-11-20T03:00:00Z',
  createdAt: '2026-11-20T02:00:00Z',
  paidAt: '2026-11-20T02:05:00Z',
  provider: 'MOMO',
  buyerId: 'b1',
  items: [
    {
      id: 'i1',
      ticketTypeId: 't1',
      ticketTypeName: 'VIP',
      quantity: 2,
      unitPrice: 250000,
      subtotal: 500000,
    },
  ],
};
const sections = {
  payment: {
    attempt: {
      state: 'SUCCEEDED',
      provider: 'MOMO',
      requestedAmount: 500000,
      transactionId: 'txn-abcdef-123456',
      verifiedAt: '2026-11-20T02:05:00Z',
    },
    cases: [],
  },
  tickets: [
    { id: 'tk1', referenceCode: 'TK-1', status: 'VALID', issuedAt: '2026-11-20T02:06:00Z' },
  ],
  delivery: [{ id: 'n1', status: 'FAILED', updatedAt: '2026-11-20T02:07:00Z' }],
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={[`/admin/orders/${order.id}?list=status%3DPAID`]}>
      <Routes>
        <Route path="/admin/orders/:id" element={<AdminOrderPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.getAdminOrderDetail.mockResolvedValue(order);
  api.getAdminUser.mockResolvedValue({
    id: 'b1',
    fullName: 'Ann Buyer',
    email: 'ann@example.com',
    phone: null,
  });
  api.getOrderSupportSection.mockImplementation((_id: string, section: keyof typeof sections) =>
    Promise.resolve(sections[section]),
  );
  api.getAdminOrderTimeline.mockResolvedValue([
    { at: '2026-11-20T02:00:00Z', kind: 'ORDER_CREATED' },
    { at: '2026-11-20T02:01:00Z', kind: 'PAYMENT_INITIATED', detail: 'MOMO' },
    { at: '2026-11-20T02:05:00Z', kind: 'PAID', detail: 'MOMO' },
    {
      at: '2026-11-20T03:00:00Z',
      kind: 'TICKET_STATUS_CHANGED',
      detail: 'TK-1 VALID -> CANCELLED: duplicate',
      actor: 'ADMIN',
    },
  ]);
});

describe('AdminOrderPage', () => {
  it('shows the header, buyer, payment and a back link that keeps the list filters', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: /DH-100/ })).toBeInTheDocument();
    expect(screen.getAllByText('$500,000.00').length).toBeGreaterThan(0);
    expect(await screen.findByText('Ann Buyer')).toBeInTheDocument();
    expect(screen.getByText('ann@example.com')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to orders' })).toHaveAttribute(
      'href',
      '/admin/orders?status=PAID',
    );
    expect((await screen.findAllByText('Confirmed')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Copy transaction ID' })).toBeInTheDocument();
  });

  it('renders the timeline and an audit log of manual changes', async () => {
    renderPage();
    expect(await screen.findByText('Payment received')).toBeInTheDocument();
    const audit = await screen.findByRole('list', { name: 'Audit log' });
    expect(within(audit).getByText(/Ticket TK-1: Valid to Cancelled\./)).toBeInTheDocument();
    expect(within(audit).getByText(/Reason: duplicate/)).toBeInTheDocument();
  });

  it('requires a reason before changing a ticket status', async () => {
    api.updateAdminTicketStatus.mockResolvedValue({ data: { id: 'tk1', status: 'CANCELLED' } });
    renderPage();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Change status of ticket TK-1' }),
    );
    await userEvent.click(screen.getByRole('menuitem', { name: 'Cancelled' }));
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', { name: 'Change status' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox'), 'Duplicate scan');
    await userEvent.click(confirm);
    await waitFor(() =>
      expect(api.updateAdminTicketStatus).toHaveBeenCalledWith(
        'tk1',
        'CANCELLED',
        'admin',
        'Duplicate scan',
      ),
    );
  });

  it('retries a failed email', async () => {
    api.retryAdminNotification.mockResolvedValue({ data: {} });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Retry email' }));
    await waitFor(() => expect(api.retryAdminNotification).toHaveBeenCalledWith('n1'));
  });

  it('resends the tickets email with a reason and refreshes the timeline', async () => {
    api.resendOrderTickets.mockResolvedValue({ data: { requestedAt: '2026-11-20T04:00:00Z' } });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Resend tickets' }));
    const dialog = await screen.findByRole('dialog');
    const send = within(dialog).getByRole('button', { name: 'Resend tickets' });
    expect(send).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox'), 'No email received');
    const before = api.getAdminOrderTimeline.mock.calls.length;
    await userEvent.click(send);
    await waitFor(() =>
      expect(api.resendOrderTickets).toHaveBeenCalledWith(order.id, 'No email received'),
    );
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    await waitFor(() =>
      expect(api.getAdminOrderTimeline.mock.calls.length).toBeGreaterThan(before),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it.each([
    [429, 'RESEND_TOO_SOON', /resent a moment ago/],
    [503, 'NOTIFICATIONS_UNAVAILABLE', /not available right now/],
    [409, 'TICKETS_NOT_RESENDABLE', /only be resent for a paid order/],
  ])('explains resend error %i %s in the dialog', async (status, code, message) => {
    const { ApiClientError } = await import('../../../api/client');
    api.resendOrderTickets.mockRejectedValue(new ApiClientError(code, status));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Resend tickets' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox'), 'Reason');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Resend tickets' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('offers no resend for an order that is not paid or has no valid ticket', async () => {
    api.getAdminOrderDetail.mockResolvedValue({ ...order, status: 'REFUNDED' });
    renderPage();
    await screen.findByRole('heading', { level: 1, name: /DH-100/ });
    await screen.findByText('TK-1');
    expect(screen.queryByRole('button', { name: 'Resend tickets' })).not.toBeInTheDocument();
  });

  it('says when the order does not exist', async () => {
    const { ApiClientError } = await import('../../../api/client');
    api.getAdminOrderDetail.mockRejectedValue(new ApiClientError('missing', 404));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('does not exist');
  });
});
