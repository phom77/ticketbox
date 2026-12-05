import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as operations from '../../../api/operations';
import * as reconciliation from '../../../api/reconciliation';
import { ToastProvider } from '../../../components/feedback/ToastProvider';
import { AdminOperationsReport } from './AdminOperationsReport';
import { AdminReconciliationView } from './AdminReconciliationView';

vi.mock('../../../api/operations');
vi.mock('../../../api/reconciliation');

const filters = {
  from: '2030-05-01',
  to: '2030-05-31',
  explicitPeriod: false,
  organizationId: '',
  eventId: '',
  error: undefined,
  instants: { from: '2030-05-01T00:00:00+07:00', to: '2030-06-01T00:00:00+07:00' },
};

beforeEach(() => vi.resetAllMocks());

describe('admin operations report', () => {
  it('shows both badges and a compact Open link, without narrowing by the default period', async () => {
    vi.mocked(operations.getOperationsReport).mockResolvedValue({
      content: [
        {
          id: 'p1',
          eventId: 'e1',
          title: 'Autumn Concert',
          venueName: 'Opera House',
          spaceName: null,
          startsAt: '2030-05-10T12:00:00Z',
          lifecycle: 'SCHEDULED',
          sales: 'ON_SALE',
          ticketingAcknowledged: true,
          checkinAcknowledged: false,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20,
    } as never);
    render(
      <MemoryRouter>
        <AdminOperationsReport filters={filters} returnTo="/admin/reports" />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Autumn Concert')).toBeVisible();
    expect(screen.getByText('Scheduled')).toBeVisible();
    expect(screen.getByText('On sale')).toBeVisible();
    expect(screen.getByRole('link', { name: /Open Autumn Concert/ })).toBeVisible();
    expect(vi.mocked(operations.getOperationsReport).mock.calls[0][1]).toEqual(
      expect.objectContaining({ from: undefined, to: undefined }),
    );
  });
});

describe('admin reconciliation view', () => {
  it('turns the inclusive end date into the exclusive end the API expects', async () => {
    vi.mocked(reconciliation.getReconciliation).mockResolvedValue({
      content: [],
      totals: {
        transactions: 0,
        paidOrderSales: 0,
        verifiedCollections: 0,
        missingSnapshots: 0,
        latestSnapshot: null,
      },
      page: 0,
      size: 20,
    });
    render(
      <ToastProvider>
        <MemoryRouter>
          <AdminReconciliationView filters={filters} />
        </MemoryRouter>
      </ToastProvider>,
    );
    await waitFor(() =>
      expect(reconciliation.getReconciliation).toHaveBeenCalledWith(
        'admin',
        expect.objectContaining({ from: '2030-05-01', to: '2030-06-01', unattributed: false }),
        0,
        expect.anything(),
      ),
    );
    expect(await screen.findByText('No payment transactions in this period.')).toBeVisible();
  });
});
