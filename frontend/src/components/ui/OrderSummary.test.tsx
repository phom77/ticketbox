import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OrderSummary } from './OrderSummary';

const lines = [
  { id: 'a', label: 'General', quantity: 2, amount: 1_000_000 },
  { id: 'b', label: 'VIP', detail: 'Row A, seat 3', amount: 2_500_000 },
];

describe('OrderSummary', () => {
  it('lists the lines and totals them with no fee row', () => {
    render(
      <OrderSummary
        title="Order summary"
        lines={lines}
        totalLabel="Total"
        subtotalLabel="Subtotal"
        allInNote="All-in price, no fees added"
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[1]).getByText('Row A, seat 3')).toBeInTheDocument();
    expect(screen.getByText('Total').parentElement).toHaveTextContent(/3[.,\s]?500[.,\s]?000/);
    expect(screen.getByText('Subtotal')).toBeInTheDocument();
    expect(screen.queryByText(/fee$/i)).not.toBeInTheDocument();
    expect(screen.getByText('All-in price, no fees added')).toBeInTheDocument();
  });

  it('uses the given total when it differs from the lines', () => {
    render(<OrderSummary title="Order" lines={lines} total={1} totalLabel="Total" />);
    expect(screen.getByText('Total').parentElement).toHaveTextContent(/1/);
    expect(screen.getByText('Total').parentElement).not.toHaveTextContent('3');
  });
});
