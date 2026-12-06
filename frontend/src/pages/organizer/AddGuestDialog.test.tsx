import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AddGuestDialog } from './AddGuestDialog';

const add = vi.hoisted(() => vi.fn());
vi.mock('../../api/management/guestLists', () => ({ addGuestListEntry: add }));
vi.mock('../../components/feedback/toast-context', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

describe('AddGuestDialog', () => {
  beforeEach(() => add.mockReset());

  it('sends the guest and reports success', async () => {
    const user = userEvent.setup();
    const onAdded = vi.fn();
    add.mockResolvedValue({});
    render(<AddGuestDialog performanceId="p1" onClose={vi.fn()} onAdded={onAdded} />);
    const submit = screen.getByRole('button', { name: 'Add guest' });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText(/Phone number/), '0901234567');
    await user.type(screen.getByLabelText(/Full name/), 'Lan Tran');
    await user.click(submit);
    await waitFor(() => expect(onAdded).toHaveBeenCalled());
    expect(add).toHaveBeenCalledWith('p1', {
      phone: '0901234567',
      fullName: 'Lan Tran',
      category: null,
      sponsor: null,
      notes: null,
    });
  });
});
