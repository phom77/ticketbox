import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BookingHeader } from './BookingHeader';

describe('BookingHeader', () => {
  it('makes the event the page heading and shows the step and the timer', () => {
    render(
      <BookingHeader
        title="Night Concert"
        meta="Sat, 12 Dec · Opera House"
        step="checkout"
        timer={<span>Payment deadline 12:00</span>}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Night Concert' })).toBeInTheDocument();
    expect(screen.getByText('Sat, 12 Dec · Opera House')).toBeInTheDocument();
    expect(screen.getByText('Payment deadline 12:00')).toBeInTheDocument();
    const steps = screen.getByRole('list', { name: 'Purchase progress' });
    expect(within(steps).getByText('Checkout').closest('li')).toHaveAttribute(
      'aria-current',
      'step',
    );
  });

  it('leaves the heading to the page and falls back to a poster placeholder', () => {
    const { container } = render(
      <BookingHeader title="Night Concert" step="tickets" titleAs="p" />,
    );
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(container.querySelector('.aud-poster-fallback')).not.toBeNull();
  });

  it('shows the poster image when the event has one', () => {
    const { container } = render(
      <BookingHeader title="Night Concert" step="done" posterUrl="https://img.test/p.jpg" />,
    );
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://img.test/p.jpg');
    expect(container.querySelector('.aud-poster-fallback')).toBeNull();
  });
});
