import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StickyActionBar } from './StickyActionBar';

describe('StickyActionBar', () => {
  it('shows the total in a polite live region next to the action', () => {
    render(
      <StickyActionBar label="2 tickets" total="2.400.000 ₫" note="All-in price, no fees added">
        <button type="button">Continue</button>
      </StickyActionBar>,
    );
    expect(screen.getByText('2.400.000 ₫')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('2 tickets')).toBeInTheDocument();
    expect(screen.getByText('All-in price, no fees added')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeInTheDocument();
  });
});
