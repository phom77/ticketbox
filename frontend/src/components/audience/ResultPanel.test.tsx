import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ResultPanel } from './ResultPanel';

describe('ResultPanel', () => {
  it('renders the title, body, facts and actions', () => {
    render(
      <ResultPanel
        tone="success"
        title="Payment received"
        facts={[{ label: 'Order', value: 'TB-1' }]}
        actions={<a href="/my-tickets">Open tickets</a>}
      >
        Your tickets are ready.
      </ResultPanel>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Payment received' })).toBeInTheDocument();
    expect(screen.getByText('Your tickets are ready.')).toBeInTheDocument();
    expect(screen.getByText('Order').nextSibling).toHaveTextContent('TB-1');
    expect(screen.getByRole('link', { name: 'Open tickets' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('announces a failed result as an alert', () => {
    render(<ResultPanel tone="danger" title="Payment failed" headingLevel={2} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Payment failed');
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
  });
});
