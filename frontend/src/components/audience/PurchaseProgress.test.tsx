import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PurchaseProgress } from './PurchaseProgress';

describe('PurchaseProgress', () => {
  it('labels the current dot and marks earlier steps complete', () => {
    render(<PurchaseProgress current="tickets" />);
    expect(screen.getByText('Step 3 of 4: Tickets')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Purchase progress' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[2]).toHaveAttribute('aria-current', 'step');
    expect(items[0]).toHaveTextContent('Choose date (completed)');
    expect(items[1]).toHaveAttribute('data-state', 'complete');
    expect(items[3]).toHaveAttribute('data-state', 'upcoming');
  });

  it('shows three steps in the bar and calls checkout Payment', () => {
    render(<PurchaseProgress current="checkout" variant="bar" />);
    expect(screen.getByText('Step 3 of 3: Payment')).toBeInTheDocument();
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent('Waiting room (completed)');
    expect(items[2]).toHaveAttribute('aria-current', 'step');
  });
});
