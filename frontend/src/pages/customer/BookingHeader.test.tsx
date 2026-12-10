import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BookingHeader } from './BookingHeader';

describe('BookingHeader', () => {
  it('makes the event the page heading and shows the three steps and the timer', () => {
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
    expect(within(steps).getByText('Payment').closest('li')).toHaveAttribute(
      'aria-current',
      'step',
    );
  });

  it('leaves the heading to the page', () => {
    render(<BookingHeader title="Night Concert" step="tickets" titleAs="p" />);
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('shows the banner, image and four dots on the stage', () => {
    const { container } = render(
      <BookingHeader
        variant="stage"
        title="Night Concert"
        step="queue"
        posterUrl="https://img.test/p.jpg"
      />,
    );
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://img.test/p.jpg');
    const items = within(screen.getByRole('list', { name: 'Purchase progress' })).getAllByRole(
      'listitem',
    );
    expect(items).toHaveLength(4);
    expect(items[1]).toHaveAttribute('aria-current', 'step');
  });

  it('shows only the title in the bar of the title variant', () => {
    render(<BookingHeader variant="title" title="Checkout" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Checkout' })).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});
