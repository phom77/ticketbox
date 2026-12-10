import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Ticket } from '../../api/tickets';
import { TicketPassViewer } from './TicketPassViewer';

function ticket(id: string, extra: Partial<Ticket> = {}): Ticket {
  return {
    id,
    referenceCode: 'TB-' + id,
    concertId: 'c1',
    concertTitle: 'Jazz Night',
    ticketTypeId: 'tt',
    ticketTypeName: 'VIP',
    qrCode: 'qr-' + id,
    status: 'VALID',
    issuedAt: new Date().toISOString(),
    ...extra,
  };
}

function open(tickets: Ticket[], startId?: string, onClose = vi.fn()) {
  render(
    <MemoryRouter>
      <TicketPassViewer
        tickets={tickets}
        startId={startId}
        eventTitle="Jazz Night"
        onClose={onClose}
      />
    </MemoryRouter>,
  );
  return onClose;
}

describe('TicketPassViewer', () => {
  const three = [
    ticket('a', { sectionLabel: 'Floor' }),
    ticket('b', { sectionLabel: 'Floor' }),
    ticket('c', { sectionLabel: 'Balcony', rowLabel: 'B', seatLabel: '4' }),
  ];

  it('starts at the chosen ticket and moves with the buttons, wrapping around', async () => {
    open(three, 'b');
    expect(screen.getByText('Ticket 2 of 3')).toBeInTheDocument();
    expect(screen.getByText('TB-b')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next ticket' }));
    expect(screen.getByText('Ticket 3 of 3')).toBeInTheDocument();
    expect(screen.getByText('Balcony')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next ticket' }));
    expect(screen.getByText('Ticket 1 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Previous ticket' }));
    expect(screen.getByText('Ticket 3 of 3')).toBeInTheDocument();
  });

  it('supports arrow keys, the numbered strip, swipe and Escape', async () => {
    const onClose = open(three);
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByText('Ticket 2 of 3')).toBeInTheDocument();
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByText('Ticket 3 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Ticket 1:/ }));
    expect(screen.getByText('Ticket 1 of 3')).toBeInTheDocument();
    const stage = screen.getByText('TB-a').closest('.wl-viewer-stage')!;
    fireEvent.touchStart(stage, { touches: [{ clientX: 200 }] });
    fireEvent.touchEnd(stage, { changedTouches: [{ clientX: 100 }] });
    expect(screen.getByText('Ticket 2 of 3')).toBeInTheDocument();
    fireEvent.touchStart(stage, { touches: [{ clientX: 100 }] });
    fireEvent.touchEnd(stage, { changedTouches: [{ clientX: 110 }] });
    expect(screen.getByText('Ticket 2 of 3')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });

  it('shows no navigation for a single ticket', () => {
    open([ticket('a')]);
    expect(screen.queryByRole('button', { name: 'Next ticket' })).not.toBeInTheDocument();
    expect(screen.getByText('Ticket 1 of 1')).toBeInTheDocument();
  });
});
