import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { TicketPass } from './TicketPass';

const base = {
  eventTitle: 'Night Concert',
  date: 'Sat, 12 Dec, 20:00',
  venue: 'Opera House',
  referenceLabel: 'Reference',
  referenceCode: 'TB-7K2M9',
  status: { label: 'Valid', tone: 'success' as const },
};

describe('TicketPass', () => {
  it('shows the event, the seat, the reference code and the status', () => {
    render(
      <TicketPass
        {...base}
        seat={{ section: 'A', row: '12', seat: '7' }}
        seatLabels={{ section: 'Section', row: 'Row', seat: 'Seat' }}
        qr={<img alt="QR code" src="data:," />}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Night Concert' })).toBeInTheDocument();
    expect(screen.getByText('Valid')).toHaveAttribute('data-tone', 'success');
    expect(screen.getByText('TB-7K2M9')).toHaveClass('aud-mono');
    expect(screen.getByText('Row').nextSibling).toHaveTextContent('12');
    expect(screen.getByAltText('QR code')).toBeInTheDocument();
  });

  it('omits the seat for general admission and runs the full-screen action', async () => {
    const onClick = vi.fn();
    render(<TicketPass {...base} action={{ label: 'Full screen', onClick }} />);
    expect(screen.queryByText('Row')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Full screen' }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
