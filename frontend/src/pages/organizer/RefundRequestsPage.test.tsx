import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as refunds from '../../api/refundRequests';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { RefundRequestsPage } from './RefundRequestsPage';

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

function renderPage(url: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <RefundRequestsPage scope="admin" />
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('RefundRequestsPage as the platform fallback', () => {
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

  it('lists requests of every organization filtered by how long they waited', async () => {
    renderPage('/admin/refund-requests?olderThanDays=3');
    await screen.findByText('Live show');
    expect(refunds.getAdminRefundRequests).toHaveBeenCalledWith(
      expect.objectContaining({ statuses: ['REQUESTED'], olderThanDays: 3, page: 0 }),
      expect.anything(),
    );
    expect(refunds.getOrganizerRefundRequests).not.toHaveBeenCalled();
  });

  it('asks for confirmation before approving', async () => {
    vi.mocked(refunds.approveAdminRefundRequest).mockResolvedValue({
      ...request,
      status: 'APPROVED',
    });
    renderPage('/admin/refund-requests');
    await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(refunds.approveAdminRefundRequest).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(refunds.approveAdminRefundRequest).toHaveBeenCalledWith('r1'));
  });
});
