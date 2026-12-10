import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Order } from '../../api/orders';
import type { Ticket, TicketTransfer } from '../../api/tickets';
import { clearPosterCache } from '../../features/event/useEventPosters';
import { MyTicketsPage } from './MyTicketsPage';
import { OrderDetailPage } from './OrderDetailPage';
import { TransferOfferPage } from './TransferOfferPage';

const api = vi.hoisted(() => ({
  getMyTickets: vi.fn(),
  getMyTransfers: vi.fn(),
  getTransfer: vi.fn(),
  decideTransfer: vi.fn(),
  getDisruptionNotices: vi.fn(),
  getOrder: vi.fn(),
  getPaymentStatus: vi.fn(),
  getRefundRequestState: vi.fn(),
  getEventSummaries: vi.fn(),
}));

vi.mock('../../features/auth/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'buyer-1', email: 'a@example.test', fullName: 'A', role: 'AUDIENCE' },
  }),
}));
vi.mock('../../api/tickets', async (original) => ({
  ...(await original<typeof import('../../api/tickets')>()),
  getMyTickets: api.getMyTickets,
  getMyTransfers: api.getMyTransfers,
  getTransfer: api.getTransfer,
  decideTransfer: api.decideTransfer,
}));
vi.mock('../../api/refundRequests', async (original) => ({
  ...(await original<typeof import('../../api/refundRequests')>()),
  getDisruptionNotices: api.getDisruptionNotices,
  getRefundRequestState: api.getRefundRequestState,
}));
vi.mock('../../api/orders', async (original) => ({
  ...(await original<typeof import('../../api/orders')>()),
  getOrder: api.getOrder,
  getPaymentStatus: api.getPaymentStatus,
}));
vi.mock('../../api/eventSummaries', () => ({ getEventSummaries: api.getEventSummaries }));

const future = new Date(Date.now() + 10 * 86_400_000).toISOString();
const past = new Date(Date.now() - 10 * 86_400_000).toISOString();

function ticket(id: string, status: Ticket['status'], startsAt: string, concertId = 'c1'): Ticket {
  return {
    id,
    referenceCode: 'TB-' + id,
    concertId,
    concertTitle: 'Event ' + concertId,
    ticketTypeId: 'tt',
    ticketTypeName: 'VIP',
    qrCode: 'qr-' + id,
    status,
    issuedAt: past,
    performanceId: 'p-' + concertId,
    eventId: 'e-' + concertId,
    performanceVenueName: 'Opera House',
    performanceStartsAt: startsAt,
  };
}

function transfer(role: 'SENT' | 'RECEIVED', status: TicketTransfer['status']): TicketTransfer {
  return {
    id: 't1',
    ticketId: 'tk',
    orderId: 'o1',
    role,
    status,
    otherPartyName: 'Linh Tran',
    concertId: 'c1',
    concertTitle: 'Jazz Night',
    eventDate: future,
    createdAt: past,
    expiresAt: future,
    newTicketId: null,
  };
}

function renderAt(path: string, route: string, element: JSX.Element) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={route} element={element} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  clearPosterCache();
  api.getMyTransfers.mockResolvedValue([]);
  api.getDisruptionNotices.mockResolvedValue([]);
  api.getEventSummaries.mockResolvedValue([]);
  api.getRefundRequestState.mockResolvedValue({ canRequest: false, blockedReason: 'NOT_PAID' });
});

describe('My tickets', () => {
  it('groups tickets by event, shows the poster fallback and filters by status', async () => {
    api.getMyTickets.mockResolvedValue([
      ticket('a', 'VALID', future),
      ticket('b', 'CANCELLED', future),
      ticket('c', 'USED', past, 'c2'),
    ]);
    renderAt('/my-tickets', '/my-tickets', <MyTicketsPage />);

    expect(await screen.findByRole('heading', { name: 'Event c1' })).toBeInTheDocument();
    expect(screen.getAllByText('VIP')).toHaveLength(2);
    expect(screen.getByText('1 valid')).toBeInTheDocument();
    expect(screen.getByText('1 cancelled')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Upcoming/ })).toBeChecked();

    await userEvent.click(screen.getByRole('radio', { name: 'Cancelled' }));
    expect(screen.getAllByText('VIP')).toHaveLength(1);

    await userEvent.click(screen.getByRole('radio', { name: 'Used' }));
    expect(screen.getByText('No matching tickets')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filter' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'All' })).toHaveFocus());
  });

  it('has one primary action per event and a collapsed list for many tickets', async () => {
    api.getMyTickets.mockResolvedValue([
      ticket('a', 'VALID', future),
      ticket('b', 'VALID', future),
      ticket('c', 'USED', future),
      ticket('d', 'VALID', future, 'c2'),
    ]);
    renderAt('/my-tickets', '/my-tickets', <MyTicketsPage />);
    await screen.findByRole('heading', { name: 'Event c1' });
    const many = screen.getByRole('article', { name: 'Event c1' });
    expect(within(many).getByText('2 valid')).toBeInTheDocument();
    expect(within(many).getByText('1 used')).toBeInTheDocument();
    expect(within(many).getAllByRole('button')).toHaveLength(2); // View tickets + list toggle
    expect(within(many).queryByRole('list')).not.toBeInTheDocument();
    await userEvent.click(within(many).getByRole('button', { name: 'Show all 3 tickets' }));
    expect(within(many).getAllByRole('listitem')).toHaveLength(3);
    expect(within(many).getByText('TB-c')).toBeInTheDocument();
    // The used ticket has no Show QR action.
    expect(within(many).getAllByRole('button', { name: /^Show QR/ })).toHaveLength(2);

    const single = screen.getByRole('article', { name: 'Event c2' });
    expect(within(single).getByRole('button', { name: /^Show QR · Event c2/ })).toBeInTheDocument();
    expect(within(single).queryByRole('button', { name: /View tickets/ })).not.toBeInTheDocument();
    expect(within(single).getByRole('link', { name: /^Details/ })).toHaveAttribute(
      'href',
      '/my-tickets/d',
    );
  });

  it('opens the pass viewer from the event action and from a row', async () => {
    api.getMyTickets.mockResolvedValue([
      ticket('a', 'VALID', future),
      ticket('b', 'VALID', future),
    ]);
    renderAt('/my-tickets', '/my-tickets', <MyTicketsPage />);
    await userEvent.click(await screen.findByRole('button', { name: /^View tickets/ }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Ticket 1 of 2')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Show QR · TB-b/ }));
    expect(screen.getByText('Ticket 2 of 2')).toBeInTheDocument();
  });

  it('opens on the past tab when nothing is upcoming', async () => {
    api.getMyTickets.mockResolvedValue([ticket('c', 'USED', past, 'c2')]);
    renderAt('/my-tickets', '/my-tickets', <MyTicketsPage />);
    expect(await screen.findByRole('heading', { name: 'Event c2' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Past/ })).toBeChecked();
  });

  it('offers a retry when tickets cannot load', async () => {
    api.getMyTickets.mockRejectedValueOnce(new Error('offline')).mockResolvedValue([]);
    renderAt('/my-tickets', '/my-tickets', <MyTicketsPage />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('You have no tickets yet')).toBeInTheDocument();
  });
});

describe('Transfer offer', () => {
  it.each([
    ['ACCEPTED', 'RECEIVED', 'The ticket is yours.'],
    ['DECLINED', 'RECEIVED', 'You declined this ticket.'],
    ['CANCELLED', 'RECEIVED', 'The sender cancelled this offer.'],
    ['EXPIRED', 'RECEIVED', 'This offer expired before it was accepted.'],
    ['ACCEPTED', 'SENT', 'Linh Tran accepted this ticket.'],
    ['DECLINED', 'SENT', 'Linh Tran declined this ticket.'],
    ['CANCELLED', 'SENT', 'You cancelled this offer.'],
    ['EXPIRED', 'SENT', 'Linh Tran did not accept in time.'],
  ] as const)('shows the final state %s for %s', async (status, role, text) => {
    api.getTransfer.mockResolvedValue(transfer(role, status));
    renderAt(
      '/my-tickets/transfers/t1',
      '/my-tickets/transfers/:transferId',
      <TransferOfferPage />,
    );
    expect(await screen.findByText(text, { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept ticket' })).not.toBeInTheDocument();
  });

  it('lets the receiver accept a pending offer', async () => {
    api.getTransfer.mockResolvedValue(transfer('RECEIVED', 'PENDING'));
    api.decideTransfer.mockResolvedValue({
      ...transfer('RECEIVED', 'ACCEPTED'),
      newTicketId: 'n1',
    });
    renderAt(
      '/my-tickets/transfers/t1',
      '/my-tickets/transfers/:transferId',
      <TransferOfferPage />,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Accept ticket' }));
    expect(api.decideTransfer).toHaveBeenCalledWith('t1', 'accept');
    expect(await screen.findByRole('link', { name: 'View ticket' })).toHaveAttribute(
      'href',
      '/my-tickets/n1',
    );
  });
});

describe('Order detail', () => {
  const order: Order = {
    id: 'o1',
    referenceCode: 'TB-1',
    concertId: 'c1',
    concertTitle: 'Jazz Night',
    status: 'PAID',
    totalAmount: 2400000,
    paymentUrl: null,
    expiresAt: past,
    createdAt: past,
    items: [
      {
        id: 'i1',
        ticketTypeId: 'tt',
        ticketTypeName: 'VIP',
        quantity: 2,
        unitPrice: 1200000,
        subtotal: 2400000,
      },
    ],
  };

  it('shows the payment method and paid time from the order and has no fee line', async () => {
    api.getOrder.mockResolvedValue({ ...order, provider: 'MOMO', paidAt: past, currency: 'VND' });
    api.getPaymentStatus.mockResolvedValue({ provider: 'VNPAY' });
    renderAt('/account/orders/o1', '/account/orders/:orderId', <OrderDetailPage />);
    expect(await screen.findByText('MoMo')).toBeInTheDocument();
    expect(screen.getByText('Paid on')).toBeInTheDocument();
    expect(screen.getByText('All-in price, no fees added')).toBeInTheDocument();
    expect(screen.queryByText(/service fee/i)).not.toBeInTheDocument();
  });

  it('falls back to the payment status when an older backend omits provider and paid time', async () => {
    api.getOrder.mockResolvedValue(order);
    api.getPaymentStatus.mockResolvedValue({ provider: 'VNPAY' });
    renderAt('/account/orders/o1', '/account/orders/:orderId', <OrderDetailPage />);
    expect(await screen.findByText('VNPay')).toBeInTheDocument();
    expect(screen.queryByText('Paid on')).not.toBeInTheDocument();
  });

  it('shows a not-found state', async () => {
    const { ApiClientError } = await import('../../api/client');
    api.getOrder.mockRejectedValue(new ApiClientError('missing', 404));
    renderAt('/account/orders/o1', '/account/orders/:orderId', <OrderDetailPage />);
    expect(await screen.findByText('Order not found')).toBeInTheDocument();
  });
});
