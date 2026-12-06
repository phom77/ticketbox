import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as refunds from '../../api/refundRequests';
import * as sales from '../../api/sales';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { RefundRequestsPage } from './RefundRequestsPage';

vi.mock('../../api/refundRequests');
vi.mock('../../api/sales');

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

function renderPage() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/organizer/refund-requests']}>
        <RefundRequestsPage />
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('RefundRequestsPage (organizer)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(sales.getSalesSummary).mockResolvedValue({ orders: 0, netTickets: 0 } as never);
    vi.mocked(refunds.getOrganizerRefundRequests).mockResolvedValue({
      content: [request],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
  });

  it('lists waiting requests of the selected organization through the organizer API', async () => {
    renderPage();
    expect(await screen.findByText('Live show')).toBeInTheDocument();
    expect(refunds.getOrganizerRefundRequests).toHaveBeenCalledWith(
      ['REQUESTED'],
      0,
      expect.anything(),
    );
    expect(refunds.getAdminRefundRequests).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'DH-1' })).toHaveAttribute(
      'href',
      '/organizer/orders/o1',
    );
  });

  it('approves with the organizer endpoint', async () => {
    vi.mocked(refunds.approveRefundRequest).mockResolvedValue({} as never);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Our team confirms the refund');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(refunds.approveRefundRequest).toHaveBeenCalledWith('r1'));
    expect(refunds.approveAdminRefundRequest).not.toHaveBeenCalled();
    expect(await screen.findByText(/Request approved/)).toBeInTheDocument();
  });

  it('declines only with a note for the buyer', async () => {
    vi.mocked(refunds.rejectRefundRequest).mockResolvedValue({} as never);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));
    const send = await screen.findByRole('button', { name: 'Send decline' });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Note for the buyer/), '  Show already happened ');
    await userEvent.click(send);
    await waitFor(() =>
      expect(refunds.rejectRefundRequest).toHaveBeenCalledWith('r1', 'Show already happened'),
    );
    expect(refunds.rejectAdminRefundRequest).not.toHaveBeenCalled();
  });
});
