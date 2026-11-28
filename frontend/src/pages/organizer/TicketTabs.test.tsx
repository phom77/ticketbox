import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { TicketTabs, type TicketTab } from './TicketTabs';

function Harness() {
  const [active, setActive] = useState<TicketTab>('types');
  return <TicketTabs label="Tickets" active={active} onChange={setActive} unassignedSeats={3} />;
}

describe('TicketTabs', () => {
  it('moves selection and focus with arrow, Home and End keys', () => {
    render(<Harness />);
    const [types, seats] = screen.getAllByRole('tab');
    types.focus();
    fireEvent.keyDown(types, { key: 'ArrowRight' });
    expect(seats).toHaveFocus();
    expect(seats).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(seats, { key: 'ArrowRight' });
    expect(types).toHaveFocus();
    fireEvent.keyDown(types, { key: 'End' });
    expect(seats).toHaveFocus();
    fireEvent.keyDown(seats, { key: 'Home' });
    expect(types).toHaveFocus();
    expect(types).toHaveAttribute('aria-selected', 'true');
  });

  it('shows how many seats still need a ticket type', () => {
    render(<Harness />);
    expect(screen.getByText('3')).toBeVisible();
  });
});
