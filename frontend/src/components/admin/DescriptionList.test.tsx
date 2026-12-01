import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DescriptionList } from './DescriptionList';

describe('DescriptionList', () => {
  it('pairs labels with values, dashes empty values and skips hidden items', () => {
    render(
      <DescriptionList
        items={[
          { label: 'Owner', value: 'TicketBox' },
          { label: 'Venue', value: '' },
          { label: 'Secret', value: 'x', hidden: true },
        ]}
      />,
    );
    expect(screen.getByText('Owner').nextElementSibling).toHaveTextContent('TicketBox');
    expect(screen.getByText('Venue').nextElementSibling).toHaveTextContent('—');
    expect(screen.queryByText('Secret')).not.toBeInTheDocument();
  });
});
