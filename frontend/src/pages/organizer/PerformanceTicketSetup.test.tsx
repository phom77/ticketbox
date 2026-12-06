import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PerformanceTicketSetup } from './PerformanceTicketSetup';

describe('PerformanceTicketSetup', () => {
  it('offers the four selling models and continues only after one is chosen', async () => {
    const user = userEvent.setup();
    const onChoose = vi.fn();
    render(<PerformanceTicketSetup disabled={false} hasLayout={false} onChoose={onChoose} />);
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    const next = screen.getByRole('button', { name: 'Continue' });
    expect(next).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: /Reserved seats/ }));
    await user.click(next);
    expect(onChoose).toHaveBeenCalledWith('reserved');
  });

  it('hides plain general admission when a map already exists and can be cancelled', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    render(
      <PerformanceTicketSetup disabled={false} hasLayout onChoose={vi.fn()} onCancel={onCancel} />,
    );
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.queryByRole('radio', { name: 'General admission' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
