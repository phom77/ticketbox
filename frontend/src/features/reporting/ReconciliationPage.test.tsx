import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReconciliationPage } from './ReconciliationPage';

const api = vi.hoisted(() => ({ getReconciliation: vi.fn(), downloadReconciliation: vi.fn() }));
vi.mock('../../api/reconciliation', () => api);
vi.mock('../../api/admin', () => ({
  getAdminConcerts: vi.fn().mockResolvedValue({ content: [{ id: 'c1', title: 'Spring tour' }] }),
}));
vi.mock('../../components/feedback/toast-context', () => ({
  useToast: () => ({ error: vi.fn(), success: vi.fn() }),
}));

const report = {
  content: [
    {
      intentId: 'i1',
      orderId: 'o1',
      referenceCode: 'TB-1',
      organizationId: 'org-1',
      concertTitle: 'Spring tour',
      provider: 'MOCK',
      paymentState: 'SUCCEEDED',
      orderStatus: 'PAID',
      requestedAmount: 500000,
      transactionId: 'tx-1',
      collectedAmount: 500000,
      attemptedAt: '2026-12-02T10:00:00Z',
      verifiedAt: '2026-12-02T10:01:00Z',
      refundAmount: null,
      refundReference: null,
      receivedAt: null,
    },
  ],
  totals: {
    transactions: 1,
    paidOrderSales: 500000,
    verifiedCollections: 500000,
    missingSnapshots: 1,
    latestSnapshot: null,
  },
  page: 0,
  size: 20,
};

function open(path = '/') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ReconciliationPage embedded />
    </MemoryRouter>,
  );
}

describe('Organizer reconciliation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getReconciliation.mockResolvedValue(report);
  });

  it('shows totals, a payment status badge and downloads the CSV', async () => {
    api.downloadReconciliation.mockResolvedValue(new Blob(['x']));
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    open();
    expect(await screen.findByText('Paid order sales')).toBeInTheDocument();
    // A processed payment on a paid order is one "Paid" badge, not two statuses.
    expect(screen.getByText('Paid')).toBeInTheDocument();
    expect(screen.queryByText('Processed')).not.toBeInTheDocument();
    expect(screen.getByText('Awaiting sync', { selector: '.tb-stat-label' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Download CSV' }));
    await waitFor(() => expect(api.downloadReconciliation).toHaveBeenCalled());
    click.mockRestore();
  });

  it('switches the date basis and refetches', async () => {
    open();
    await screen.findByText('Paid order sales');
    fireEvent.click(screen.getByRole('radio', { name: 'Collection verified' }));
    await waitFor(() =>
      expect(api.getReconciliation).toHaveBeenLastCalledWith(
        'organizer',
        expect.objectContaining({ basis: 'COLLECTION' }),
        0,
        expect.anything(),
      ),
    );
  });

  it('rejects an end date before the start without calling the API', async () => {
    open('/?from=2026-12-10&to=2026-12-05');
    expect(await screen.findByRole('alert')).toHaveTextContent(/start date and a later end date/i);
    expect(api.getReconciliation).not.toHaveBeenCalled();
  });
});
