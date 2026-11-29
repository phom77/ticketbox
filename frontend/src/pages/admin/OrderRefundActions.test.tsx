import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { OrderSupportDetails } from '../../api/admin';
import { OrderRefundActions } from './OrderRefundActions';

vi.mock('../../features/auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'admin-2', role: 'ADMIN' } }),
}));

type Payment = OrderSupportDetails['payment'];
const attempt = {
  provider: 'MOMO',
  state: 'SUCCEEDED',
  transactionId: 'tx-1',
  verifiedAt: '2026-12-01T10:00:00Z',
  requestedAmount: 500000,
} as NonNullable<Payment['attempt']>;

function renderActions(cases: Payment['cases']) {
  return render(
    <OrderRefundActions
      orderId="o1"
      attempt={attempt}
      cases={cases}
      onUpdate={vi.fn()}
      onReload={vi.fn()}
    />,
  );
}

describe('OrderRefundActions for admins', () => {
  it('never offers to start a full refund on a paid order', () => {
    const { container } = renderActions([]);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('button', { name: /full refund/i })).not.toBeInTheDocument();
  });

  it('still lets an admin approve a refund requested by someone else', () => {
    renderActions([
      { id: 'c1', state: 'REQUESTED', requestedBy: 'admin-1', amount: 500000 },
    ] as Payment['cases']);
    expect(screen.getByRole('button', { name: 'Approve request' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /full refund/i })).not.toBeInTheDocument();
  });
});
