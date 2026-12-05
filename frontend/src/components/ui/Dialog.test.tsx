import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './Dialog';

describe('ConfirmDialog', () => {
  it('focuses Cancel, confirms, and closes on Escape', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        title="Pause sales?"
        description="No new orders can start."
        confirmLabel="Pause"
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Pause sales?' });
    expect(dialog).toHaveAccessibleDescription('No new orders can start.');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onConfirm).toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('cannot be dismissed while busy', () => {
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        title="Pause?"
        description="d"
        loading
        onConfirm={() => undefined}
        onClose={onClose}
      />,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
