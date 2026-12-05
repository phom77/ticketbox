import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as refunds from '../../api/refundRequests';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { AdminRefundRequestsPage } from './AdminRefundRequestsPage';

vi.mock('../../api/refundRequests');

const request = {
  id: 'r1',
  orderId: 'o1',
  orderReference: 'DH-1',
  concertId: 'c1',
  concertTitle: 'Live show',
  amount: 500000,
  status: 'REQUESTED' as const,
  origin: 'BUYER' as const,
  reason: 'Cannot attend',
  createdAt: '2026-11-20T03:00:00Z',
  awaitingCase: false,
};

function renderPage(url = '/admin/refund-requests') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <AdminRefundRequestsPage />
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('AdminRefundRequestsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(refunds.getAdminRefundRequests).mockResolvedValue({
      content: [request],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('filters by how long requests waited and shows an age badge', async () => {
    renderPage('/admin/refund-requests?olderThanDays=3');
    await screen.findByText('Live show');
    expect(refunds.getAdminRefundRequests).toHaveBeenCalledWith(
      expect.objectContaining({ statuses: ['REQUESTED'], olderThanDays: 3, page: 0 }),
      expect.anything(),
    );
    expect(screen.getByText(/^Waiting \d+ days/)).toBeInTheDocument();
  });

  it('shows buyer and provider when the request carries them, in the request currency', async () => {
    vi.mocked(refunds.getAdminRefundRequests).mockResolvedValue({
      content: [
        { ...request, buyerEmail: 'buyer@example.test', provider: 'MOMO', currency: 'USD' },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    renderPage();
    expect(await screen.findByText('buyer@example.test')).toBeVisible();
    expect(screen.getByText('MoMo')).toBeVisible();
    expect(screen.getByText(/\$500,000/)).toBeVisible();
  });

  it('omits the buyer and provider columns when the fields are absent', async () => {
    renderPage();
    await screen.findByText('Live show');
    expect(screen.queryByRole('columnheader', { name: 'Buyer' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('columnheader', { name: 'Payment provider' }),
    ).not.toBeInTheDocument();
  });

  it('links each row to the order page', async () => {
    renderPage();
    const link = await screen.findByRole('link', { name: /DH-1/ });
    expect(link).toHaveAttribute('href', '/admin/orders/o1');
  });

  it('states the amount and asks before approving', async () => {
    vi.mocked(refunds.approveAdminRefundRequest).mockResolvedValue({
      ...request,
      status: 'APPROVED',
    });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(refunds.approveAdminRefundRequest).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(/500[.,]000/);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(refunds.approveAdminRefundRequest).toHaveBeenCalledWith('r1'));
  });

  it('needs a note before declining', async () => {
    vi.mocked(refunds.rejectAdminRefundRequest).mockResolvedValue({
      ...request,
      status: 'REJECTED',
    });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));
    const dialog = await screen.findByRole('alertdialog');
    const confirm = within(dialog).getByRole('button', { name: 'Send decline' });
    expect(confirm).toBeDisabled();
    await userEvent.type(within(dialog).getByRole('textbox'), 'Outside the policy');
    await userEvent.click(confirm);
    await waitFor(() =>
      expect(refunds.rejectAdminRefundRequest).toHaveBeenCalledWith('r1', 'Outside the policy'),
    );
  });
});
