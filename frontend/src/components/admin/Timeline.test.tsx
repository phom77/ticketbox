import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Timeline } from './Timeline';

describe('Timeline', () => {
  it('lists events in the given order with their times', () => {
    render(
      <Timeline
        label="Order history"
        items={[
          {
            id: '1',
            title: 'Order placed',
            time: 'Nov 26, 2026, 10:19 PM',
            dateTime: '2026-11-26T15:19:00Z',
          },
          { id: '2', title: 'Payment received', description: 'MoMo', tone: 'success' },
        ]}
      />,
    );
    const items = within(screen.getByRole('list', { name: 'Order history' })).getAllByRole(
      'listitem',
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Order placed');
    expect(screen.getByText('Nov 26, 2026, 10:19 PM')).toHaveAttribute(
      'datetime',
      '2026-11-26T15:19:00Z',
    );
    expect(items[1]).toHaveTextContent('MoMo');
  });
});
