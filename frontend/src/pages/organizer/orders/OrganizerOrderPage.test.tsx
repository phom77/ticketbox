import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as admin from '../../../api/admin';
import { ApiClientError } from '../../../api/client';
import { ToastProvider } from '../../../components/feedback/ToastProvider';
import { OrganizerOrderPage } from './OrganizerOrderPage';

vi.mock('../../../api/admin');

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
  items: [
    {
      id: 'i1',
      ticketTypeId: 't',
      ticketTypeName: 'VIP',
      quantity: 1,
      unitPrice: 500000,
      subtotal: 500000,
    },
  ],
};

function renderPage() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/organizer/orders/o1?list=status%3DPAID']}>
        <Routes>
          <Route path="/organizer/orders/:id" element={<OrganizerOrderPage />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('OrganizerOrderPage', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('shows the order and its sections through the organizer API, with a back link keeping filters', async () => {
    vi.mocked(admin.getAdminOrderDetail).mockResolvedValue(order);
    vi.mocked(admin.getOrderSupportSection).mockImplementation(((_id: string, section: string) =>
      Promise.resolve(
        section === 'payment'
          ? { attempt: null, cases: [] }
          : section === 'tickets'
            ? [
                {
                  id: 't1',
                  referenceCode: 'TK-1',
                  status: 'VALID',
                  issuedAt: '2026-12-01T00:00:00Z',
                },
              ]
            : [],
      )) as never);
    renderPage();
    expect(await screen.findByText('VIP')).toBeInTheDocument();
    expect(await screen.findByText('TK-1')).toBeInTheDocument();
    expect(admin.getAdminOrderDetail).toHaveBeenCalledWith('o1', 'organizer', expect.anything());
    expect(screen.getByRole('link', { name: 'Back to orders' })).toHaveAttribute(
      'href',
      '/organizer/orders?status=PAID',
    );
    expect(screen.queryByRole('button', { name: /resend|refund/i })).not.toBeInTheDocument();
  });

  it('explains when access to the order is gone', async () => {
    vi.mocked(admin.getAdminOrderDetail).mockRejectedValue(
      new ApiClientError('forbidden', 403) as never,
    );
    vi.mocked(admin.getOrderSupportSection).mockResolvedValue([] as never);
    renderPage();
    expect(await screen.findByText('You no longer have access to this order.')).toBeInTheDocument();
  });
});
