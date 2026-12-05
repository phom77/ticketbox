import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CountBadge, LifecycleBadge } from './Badge';

describe('badges', () => {
  it('hides a zero count and caps large ones', () => {
    const { container, rerender } = render(<CountBadge count={0} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<CountBadge count={240} label="240 waiting" />);
    expect(screen.getByText('99+')).toBeInTheDocument();
    expect(screen.getByText('240 waiting')).toBeInTheDocument();
  });

  it('uses the shared tone for a lifecycle state', () => {
    render(<LifecycleBadge status="CANCELLED" />);
    expect(screen.getByText('Cancelled')).toHaveAttribute('data-tone', 'danger');
  });
});
