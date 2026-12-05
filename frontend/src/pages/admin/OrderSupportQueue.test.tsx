import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as queue from '../../api/supportQueue';
import { ToastProvider } from '../../components/feedback/ToastProvider';
import { OrderSupportQueue } from './OrderSupportQueue';

vi.mock('../../api/supportQueue');

const page = (items: queue.SupportQueueItem[]) => ({
  content: items,
  page: 0,
  size: 10,
  totalElements: items.length,
  totalPages: 1,
});
const item = {
  orderId: 'o1',
  referenceCode: 'DH-1',
  sourceId: 's1',
  state: 'UNKNOWN',
  updatedAt: '2026-11-20T02:00:00Z',
  retryable: true,
};

function renderQueue(onFilterChange = vi.fn()) {
  render(
    <ToastProvider>
      <MemoryRouter>
        <OrderSupportQueue onFilterChange={onFilterChange} />
      </MemoryRouter>
    </ToastProvider>,
  );
  return onFilterChange;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(queue.getSupportQueue).mockImplementation((kind) =>
    Promise.resolve(page(kind === 'UNKNOWN_PAYMENT' ? [item] : [])),
  );
});

describe('OrderSupportQueue', () => {
  it('shows kind counts and rows that open the order page', async () => {
    renderQueue();
    const link = await screen.findByRole('link', { name: /DH-1/ });
    expect(link).toHaveAttribute('href', '/admin/orders/o1');
    expect(await screen.findByRole('radio', { name: /Payment result unknown\s*1/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Refund waiting' })).not.toBeChecked();
    expect(screen.getByRole('link', { name: 'Inspect order' })).toHaveAttribute(
      'href',
      '/admin/orders/o1',
    );
  });

  it('has one empty state for a kind with nothing waiting', async () => {
    const changed = renderQueue();
    await userEvent.click(await screen.findByRole('radio', { name: /Refund waiting/ }));
    expect(changed).toHaveBeenCalledWith('PENDING_REFUND');
    expect(await screen.findByText('No cases of this type are waiting.')).toBeInTheDocument();
  });

  it('rechecks a payment from the row', async () => {
    vi.mocked(queue.retrySupportItem).mockResolvedValue({} as never);
    renderQueue();
    await userEvent.click(await screen.findByRole('button', { name: 'Check payment again' }));
    await waitFor(() => expect(queue.retrySupportItem).toHaveBeenCalled());
  });
});
