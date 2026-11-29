import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LifecycleBadge, SalesBadge, StatusBadge } from './StatusBadge';
import { lifecycleStatuses, salesStatuses, statusTones } from './statusTones';

describe('status badges', () => {
  it('labels every lifecycle and sales status in words', () => {
    const labels = [
      ...lifecycleStatuses.map((status) => {
        const { unmount } = render(<LifecycleBadge status={status} />);
        const text = document.body.textContent ?? '';
        unmount();
        return text;
      }),
      ...salesStatuses.map((status) => {
        const { unmount } = render(<SalesBadge status={status} />);
        const text = document.body.textContent ?? '';
        unmount();
        return text;
      }),
    ];
    expect(labels).toEqual([
      'Draft',
      'In review',
      'Scheduled',
      'Live',
      'Ended',
      'Cancelled',
      'Not on sale',
      'On sale',
      'Sold out',
      'Sales closed',
    ]);
    for (const label of labels) expect(label).not.toMatch(/_/);
  });

  it('uses one tone per status', () => {
    render(<LifecycleBadge status="LIVE" />);
    expect(screen.getByText('Live')).toHaveClass('adm-badge-success');
    expect(statusTones.CANCELLED).toBe('danger');
    expect(statusTones.ON_SALE).toBe('success');
  });

  it('renders a plain badge', () => {
    render(<StatusBadge tone="info">Hello</StatusBadge>);
    expect(screen.getByText('Hello')).toHaveClass('adm-badge-info');
  });
});
